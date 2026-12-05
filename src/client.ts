import type {
  SpotifyCreatorsConfig,
  EpisodeDraftResponse,
  AudioSignedUrlResponse,
  ProcessUploadResponse,
  ImageSignedUrlResponse,
  EpisodeOverview,
  UpdateEpisodeOptions,
  EpisodeListItem,
} from "./types";
import { readFileSync, statSync } from "fs";
import { basename } from "path";

export class SpotifyCreatorsClient {
  private bearerToken: string;
  private showUri: string;
  private stationId: number;
  private webStationId: string;
  private userId: number;
  private anchorApiBaseUrl: string;
  private graphBaseUrl: string;

  constructor(config?: Partial<SpotifyCreatorsConfig>) {
    this.bearerToken =
      config?.bearerToken || process.env.SPOTIFY_BEARER_TOKEN || "";
    this.showUri = config?.showUri || process.env.SPOTIFY_SHOW_URI || "";
    this.stationId = Number(
      config?.stationId || process.env.SPOTIFY_STATION_ID || 0,
    );
    this.webStationId =
      config?.webStationId || process.env.SPOTIFY_WEB_STATION_ID || "";
    this.userId = Number(config?.userId || process.env.SPOTIFY_USER_ID || 0);
    this.anchorApiBaseUrl =
      config?.anchorApiBaseUrl || "https://api-v5.anchor.fm";
    this.graphBaseUrl =
      config?.graphBaseUrl || "https://creators-graph.spotify.com/v2/graph-pq";

    if (!this.bearerToken) {
      throw new Error("Missing SPOTIFY_BEARER_TOKEN in config or environment");
    }
  }

  private get authHeaders(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.bearerToken}`,
      "Anchor-Client-Type": "web",
      "Anchor-API-Version": "3.8.3",
      Origin: "https://creators.spotify.com",
      Referer: "https://creators.spotify.com/",
      "sec-ch-ua-platform": '"Linux"',
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36",
    };
  }

  /**
   * List indexed episodes from Creators GraphQL API
   */
  async listEpisodes(
    page = 1,
    pageSize = 10,
  ): Promise<{
    items: EpisodeListItem[];
    totalItems: number;
    totalPages: number;
  }> {
    const payload = {
      variables: {
        showUri: this.showUri,
        currentPage: page,
        pageSize: pageSize,
        sortOrder: null,
        sortBy: null,
        search: null,
        filter: null,
        includeMembershipTiers: true,
        analyticsWindow: "WINDOW_ALL_TIME",
      },
      operationName: "WebGetIndexedEpisodeList",
      extensions: {
        persistedQuery: {
          version: 1,
          sha256Hash:
            "da95dd0d5c5e3ffed3150f34f1d9674b6cd3548cdf59a49a37e1a65b325c9e98",
        },
      },
    };

    const res = await fetch(this.graphBaseUrl, {
      method: "POST",
      headers: {
        ...this.authHeaders,
        "content-type": "application/json",
        "x-creator-client": "public-website",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(
        `Failed to list episodes: ${res.status} ${res.statusText} - ${await res.text()}`,
      );
    }

    const data = await res.json();
    const episodeData = data.data?.showByShowUri?.episodesV2;
    return {
      items: episodeData?.items || [],
      totalItems: episodeData?.pagination?.totalItems || 0,
      totalPages: episodeData?.pagination?.totalPages || 0,
    };
  }

  /**
   * Create an empty episode draft
   */
  async createEpisodeDraft(hourOffset = -2): Promise<EpisodeDraftResponse> {
    const url = `${this.anchorApiBaseUrl}/v3/stations/${this.stationId}/episodes?isMumsCompatible=true&returnWebIds=true`;
    for (let attempt = 1; attempt <= 5; attempt++) {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          ...this.authHeaders,
          "content-type": "application/json",
        },
        body: JSON.stringify({ hourOffset }),
      });

      if (res.ok) {
        return (await res.json()) as EpisodeDraftResponse;
      }

      if ((res.status === 429 || res.status >= 500) && attempt < 5) {
        const delayMs = 5000 * attempt;
        console.warn(
          `[createEpisodeDraft] ${res.status} on attempt ${attempt}/5, retrying in ${delayMs}ms...`,
        );
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }

      throw new Error(
        `Failed to create episode draft: ${res.status} ${res.statusText} - ${await res.text()}`,
      );
    }
    throw new Error("Failed to create episode draft after 5 attempts");
  }

  /**
   * Get numeric episode ID from Spotify episode URI
   */
  async getEpisodeIdFromUri(episodeUri: string): Promise<number> {
    const url = `${this.anchorApiBaseUrl}/v3/episodes/${encodeURIComponent(episodeUri)}/episodeId?isMumsCompatible=true`;
    const res = await fetch(url, {
      method: "GET",
      headers: this.authHeaders,
    });

    if (!res.ok) {
      throw new Error(
        `Failed to get episode ID from URI: ${res.status} ${await res.text()}`,
      );
    }

    const data = await res.json();
    return typeof data === "number" ? data : data.episodeId;
  }

  /**
   * Get overview of an episode
   */
  async getEpisodeOverview(
    episodeId: number | string,
  ): Promise<EpisodeOverview> {
    const url = `${this.anchorApiBaseUrl}/v3/episodes/${episodeId}/overview?isMumsCompatible=true&returnWebIds=true`;
    const res = await fetch(url, {
      method: "GET",
      headers: this.authHeaders,
    });

    if (!res.ok) {
      throw new Error(
        `Failed to get episode overview: ${res.status} ${await res.text()}`,
      );
    }

    return (await res.json()) as EpisodeOverview;
  }

  /**
   * Get S3 presigned upload URL for audio
   */
  async getAudioSignedUrl(
    episodeId: number | string,
    filename: string,
    mimeType = "audio/mpeg",
  ): Promise<AudioSignedUrlResponse> {
    const cleanFilename = filename.replace(/[^a-zA-Z0-9-.]/g, "-");
    const encodedMime = encodeURIComponent(mimeType);
    const url = `${this.anchorApiBaseUrl}/v3/episodes/${episodeId}/upload/signedUrl?filename=${cleanFilename}&type=${encodedMime}&isMumsCompatible=true&isMultipartUpload=true&numParts=1&uploadType=audio`;

    const res = await fetch(url, {
      method: "GET",
      headers: this.authHeaders,
    });

    if (!res.ok) {
      throw new Error(
        `Failed to get audio signed URL: ${res.status} ${await res.text()}`,
      );
    }

    return (await res.json()) as AudioSignedUrlResponse;
  }

  /**
   * Upload binary buffer/file to S3 presigned URL
   */
  async uploadBinaryToS3(
    presignedUrl: string,
    data: Buffer | Uint8Array,
    contentType?: string,
  ): Promise<string | null> {
    const headers: Record<string, string> = {
      "Cache-Control": "public",
    };
    if (contentType) {
      headers["Content-Type"] = contentType;
    }

    const maxAttempts = 4;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(presignedUrl, {
          method: "PUT",
          headers,
          body: data,
        });

        if (!res.ok) {
          const text = await res.text();
          if (res.status >= 500 && attempt < maxAttempts) {
            console.warn(
              `S3 upload attempt ${attempt} got ${res.status}, retrying...`,
            );
            await new Promise((r) => setTimeout(r, attempt * 2000));
            continue;
          }
          throw new Error(
            `Failed S3 direct upload: ${res.status} ${res.statusText} - ${text}`,
          );
        }

        const etag = res.headers.get("etag")?.replace(/"/g, "") || null;
        return etag;
      } catch (err) {
        if (attempt < maxAttempts) {
          console.warn(
            `S3 upload attempt ${attempt} failed (${(err as Error).message}), retrying in ${attempt * 2}s...`,
          );
          await new Promise((r) => setTimeout(r, attempt * 2000));
          continue;
        }
        throw err;
      }
    }
    throw new Error("Failed S3 direct upload after retries");
  }

  /**
   * Confirm and process audio upload
   */
  async processAudioUpload(params: {
    requestUuid: string;
    episodeId: number;
    caption: string;
    uploadId?: string;
    etag?: string | null;
  }): Promise<ProcessUploadResponse> {
    const url = `${this.anchorApiBaseUrl}/v3/upload/${params.requestUuid}/process_upload?isMumsCompatible=true`;
    const payload = {
      userId: this.userId,
      stationId: this.stationId,
      episodeId: params.episodeId,
      uploadType: "default",
      origin: "episode-media:upload",
      caption: params.caption,
      isExtractedFromVideo: true,
      isMultipartUpload: true,
      parts: params.etag ? [{ partNumber: 1, etag: params.etag }] : [],
      uploadId: params.uploadId || "",
    };

    const res = await fetch(url, {
      method: "POST",
      headers: {
        ...this.authHeaders,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(
        `Failed to process audio upload: ${res.status} ${await res.text()}`,
      );
    }

    return (await res.json()) as ProcessUploadResponse;
  }

  /**
   * Get S3 presigned upload URL for episode cover image
   */
  async getImageSignedUrl(
    webEpisodeId: string,
    mimeType = "image/jpeg",
  ): Promise<ImageSignedUrlResponse> {
    const encodedMime = encodeURIComponent(mimeType);
    const url = `${this.anchorApiBaseUrl}/v3/episodes/webEpisodeId:${webEpisodeId}/images/upload/signed_url?webStationId=${this.webStationId}&contentType=${encodedMime}&isMumsCompatible=true`;

    const res = await fetch(url, {
      method: "GET",
      headers: this.authHeaders,
    });

    if (!res.ok) {
      throw new Error(
        `Failed to get image signed URL: ${res.status} ${await res.text()}`,
      );
    }

    return (await res.json()) as ImageSignedUrlResponse;
  }

  /**
   * Confirm and process image cover upload
   */
  async processImageUpload(
    webEpisodeId: string,
    requestUuid: string,
  ): Promise<any> {
    const url = `${this.anchorApiBaseUrl}/v3/episodes/webEpisodeId:${webEpisodeId}/images/upload/${requestUuid}/process_upload?isMumsCompatible=true`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        ...this.authHeaders,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        uploadType: "episode_image",
        webEpisodeId: webEpisodeId,
      }),
    });

    if (!res.ok) {
      throw new Error(
        `Failed to process image cover: ${res.status} ${await res.text()}`,
      );
    }

    return await res.json();
  }

  /**
   * Update Episode details (Title, Description, Status, Schedule date)
   */
  async updateEpisode(
    episodeId: number | string,
    options: UpdateEpisodeOptions,
  ): Promise<any> {
    const url = `${this.anchorApiBaseUrl}/v3/episodes/${episodeId}/update?isMumsCompatible=true`;
    const payload = {
      userId: this.userId,
      ...options,
    };

    for (let attempt = 1; attempt <= 4; attempt++) {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          ...this.authHeaders,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (res.status === 429 && attempt < 4) {
        const waitMs = attempt * 10000;
        console.warn(
          `Rate limited (429) on updateEpisode, waiting ${waitMs / 1000}s...`,
        );
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }

      if (!res.ok) {
        throw new Error(
          `Failed to update episode: ${res.status} ${await res.text()}`,
        );
      }

      return await res.json();
    }
    throw new Error("Failed to update episode after retries");
  }

  /**
   * Change status of episode to Scheduled
   * @param publishOn Date or ISO String (e.g. 2026-11-18T19:23:00.000Z)
   */
  async scheduleEpisode(
    episodeId: number | string,
    publishOn: Date | string,
  ): Promise<any> {
    const isoString =
      publishOn instanceof Date
        ? publishOn.toISOString()
        : new Date(publishOn).toISOString();
    return this.updateEpisode(episodeId, {
      isPublished: true,
      publishOn: isoString,
      wizardDraftedToPublishOn: isoString,
    });
  }

  /**
   * Change status of episode to Draft
   */
  async unpublishToDraft(episodeId: number | string): Promise<any> {
    return this.updateEpisode(episodeId, {
      isPublished: false,
      publishOn: null,
    });
  }

  /**
   * High-level helper: Upload cover image file and attach to episode
   */
  async uploadCoverImage(
    webEpisodeId: string,
    imagePath: string,
    mimeType = "image/jpeg",
  ): Promise<any> {
    const imageBytes = readFileSync(imagePath);
    const { signedUrl, requestUuid } = await this.getImageSignedUrl(
      webEpisodeId,
      mimeType,
    );
    await this.uploadBinaryToS3(signedUrl, imageBytes, mimeType);
    return await this.processImageUpload(webEpisodeId, requestUuid);
  }

  /**
   * High-level complete workflow:
   * 1. Create episode draft
   * 2. Upload audio file
   * 3. (Optional) Upload cover image
   * 4. Set Title & Description
   * 5. Set Status: Draft / Publish Now / Schedule
   */
  async createFullEpisode(params: {
    audioFilePath: string;
    title: string;
    description: string;
    coverImagePath?: string;
    scheduleDate?: Date | string; // If provided, schedules episode. If null/undefined and publishImmediately=true, publishes now.
    publishImmediately?: boolean;
    seasonNumber?: number;
    episodeNumber?: number;
    episodeType?: "full" | "trailer" | "bonus";
    isExplicit?: boolean;
  }): Promise<{
    episodeId: number;
    webEpisodeId: string;
    episodeUri: string;
    status: string;
  }> {
    console.log(`[SpotifyCreators] 1. Creating episode draft...`);
    const draft = await this.createEpisodeDraft();
    const episodeId = await this.getEpisodeIdFromUri(draft.episodeUri);
    const audioFileName = basename(params.audioFilePath);

    console.log(
      `[SpotifyCreators] 2. Requesting S3 upload URL for ${audioFileName}...`,
    );
    const signedData = await this.getAudioSignedUrl(episodeId, audioFileName);
    const partUrl = signedData.signedUrlParts[0]?.url;
    if (!partUrl) throw new Error("No S3 upload part URL received");

    console.log(`[SpotifyCreators] 3. Uploading audio binary to S3...`);
    const audioBytes = readFileSync(params.audioFilePath);
    const etag = await this.uploadBinaryToS3(partUrl, audioBytes);

    console.log(`[SpotifyCreators] 4. Processing audio upload...`);
    await this.processAudioUpload({
      requestUuid: signedData.requestUuid,
      episodeId,
      caption: audioFileName,
      uploadId: signedData.uploadId,
      etag,
    });

    if (params.coverImagePath) {
      console.log(`[SpotifyCreators] 5. Uploading cover image...`);
      await this.uploadCoverImage(draft.webEpisodeId, params.coverImagePath);
    }

    console.log(`[SpotifyCreators] 6. Updating metadata and status...`);
    let isPublished = false;
    let publishOn: string | null = null;
    let statusText = "draft";

    if (params.scheduleDate) {
      publishOn =
        params.scheduleDate instanceof Date
          ? params.scheduleDate.toISOString()
          : new Date(params.scheduleDate).toISOString();
      isPublished = true;
      statusText = `scheduled for ${publishOn}`;
    } else if (params.publishImmediately) {
      isPublished = true;
      publishOn = null;
      statusText = "published";
    }

    // Save metadata
    await this.updateEpisode(episodeId, {
      title: params.title,
      description: params.description.startsWith("<p>")
        ? params.description
        : `<p>${params.description}</p>`,
      seasonNumber: params.seasonNumber || null,
      episodeNumber: params.episodeNumber || null,
      episodeType: params.episodeType || "full",
      podcastEpisodeIsExplicit: params.isExplicit || false,
      isPublished,
      publishOn,
      wizardDraftedToPublishOn: publishOn,
    });

    console.log(
      `[SpotifyCreators] Episode created successfully! [Status: ${statusText}]`,
    );
    return {
      episodeId,
      webEpisodeId: draft.webEpisodeId,
      episodeUri: draft.episodeUri,
      status: statusText,
    };
  }
}
