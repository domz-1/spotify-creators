export interface SpotifyCreatorsConfig {
  bearerToken: string;
  showUri: string;
  stationId: number | string;
  webStationId?: string;
  userId: number | string;
  anchorApiBaseUrl?: string;
  graphBaseUrl?: string;
}

export interface EpisodeDraftResponse {
  episodeUri: string;
  webEpisodeId: string;
}

export interface AudioSignedUrlResponse {
  fileKey: string;
  filename: string;
  requestUuid: string;
  uploadId?: string;
  signedUrlParts: Array<{
    partNumber: number;
    url: string;
  }>;
}

export interface ProcessUploadResponse {
  requestUuid: string;
}

export interface ImageSignedUrlResponse {
  signedUrl: string;
  requestUuid: string;
}

export interface EpisodeOverview {
  userId: number;
  title: string | null;
  description?: string;
  imageId: string | null;
  isDeleted: boolean;
  hourOffset: number;
  created: string;
  isPublished: boolean;
  createdUnixTimestamp: number;
  publishOnUnixTimestamp: number | null;
  spotifyUri: string;
  shareLinkPath: string;
  webEpisodeId: string;
  webStationId: string;
}

export interface UpdateEpisodeOptions {
  title?: string;
  description?: string;
  seasonNumber?: number | null;
  episodeNumber?: number | null;
  episodeType?: "full" | "trailer" | "bonus";
  isPublished?: boolean;
  podcastEpisodeIsExplicit?: boolean;
  publishOn?: string | null; // ISO 8601 string: e.g. "2026-11-18T19:23:00.000Z"
  wizardDraftedToPublishOn?: string | null;
}

export interface EpisodeListItem {
  title: string;
  uri: string;
  episodeId: number;
  publishedOn?: { seconds: number };
  createdOn?: { seconds: number };
  contentType: string;
  coverArt?: {
    small?: { url: string };
    large?: { url: string };
  };
  asset?: {
    downloadUrl: string;
    lengthMs: number;
  };
}
