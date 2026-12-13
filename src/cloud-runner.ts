import { SpotifyCreatorsClient } from "./client";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

interface BatchEpisodeInput {
  url: string;
  title?: string;
  description?: string;
  coverUrl?: string;
  scheduleDate?: string;
  status?: "draft" | "schedule" | "publish";
}

interface VideoMeta {
  id: string;
  title: string;
  description: string;
  thumbnail?: string;
}

function formatTime(s: number): string {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
}

function getCookiesArg(): string {
  const cookiesPath = process.env.YT_COOKIES_FILE;
  return cookiesPath && fs.existsSync(cookiesPath)
    ? `--cookies "${cookiesPath}" `
    : "";
}

function downloadAudio(url: string, outPath: string, quality: string): string {
  const isDirectAudio =
    /\.(mp3|m4a|ogg|opus|wav|aac|flac)(\?.*)?$/i.test(url) ||
    url.includes("makhzan.nuqayah.org");
  if (isDirectAudio) {
    const rawPath = `${outPath}.raw`;
    execSync(`curl -fsSL --retry 3 --max-time 600 -o "${rawPath}" "${url}"`, {
      stdio: "inherit",
    });
    execSync(
      `ffmpeg -y -i "${rawPath}" -vn -acodec libmp3lame -q:a ${quality} "${outPath}"`,
      { stdio: "inherit" },
    );
    if (fs.existsSync(rawPath)) fs.unlinkSync(rawPath);
    return outPath;
  }
  const cookiesArg = getCookiesArg();
  execSync(
    `yt-dlp ${cookiesArg}--js-runtimes bun --remote-components ejs:github -f "ba/b" --extract-audio --audio-format mp3 --audio-quality ${quality} -o "${outPath}" "${url}"`,
    { stdio: "inherit" },
  );
  return outPath;
}

function getVideoMetadata(url: string): VideoMeta {
  try {
    const cookiesArg = getCookiesArg();
    const out = execSync(
      `yt-dlp ${cookiesArg}--js-runtimes bun --remote-components ejs:github --no-warnings --skip-download --dump-single-json "${url}"`,
      { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
    );
    const data = JSON.parse(out);
    return {
      id: data.id || "",
      title: data.title || "حلقة صوتية جديدة",
      description: data.description || "",
      thumbnail: data.thumbnail || "",
    };
  } catch {
    return {
      id: "",
      title: "حلقة صوتية جديدة",
      description: "",
    };
  }
}

function getPlaylistUrls(
  playlistUrl: string,
  startIndex?: number,
  endIndex?: number,
): Array<{ index: number; url: string; title: string }> {
  const cookiesArg = getCookiesArg();
  const rangeArgs =
    startIndex || endIndex
      ? `--playlist-items ${startIndex || 1}:${endIndex || ""} `
      : "";
  const out = execSync(
    `yt-dlp ${cookiesArg}--flat-playlist --no-warnings ${rangeArgs}--print "%(playlist_index)s\t%(id)s\t%(title)s" "${playlistUrl}"`,
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
  ).trim();
  return out
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [idxStr, id, ...titleParts] = line.split("\t");
      return {
        index: parseInt(idxStr, 10) || 0,
        url: `https://www.youtube.com/watch?v=${id}`,
        title: titleParts.join("\t"),
      };
    });
}

function formatYtDescriptionWithTimeline(
  ytDescription: string,
  extraFooter = "",
): string {
  if (!ytDescription.trim()) {
    return extraFooter ? `<p>${extraFooter}</p>` : "";
  }
  const lines = ytDescription.split("\n");
  const cleanedLines: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    // Skip external podcast platform promo links
    if (
      trimmed.includes("soundcloud.com") ||
      trimmed.includes("podcasts.apple.com") ||
      trimmed.includes("podbean.com") ||
      trimmed.includes("t.me/") ||
      trimmed.startsWith("🎧 للاستماع") ||
      trimmed.startsWith("(#Podbean)")
    ) {
      continue;
    }
    cleanedLines.push(line);
  }
  const bodyHtml = `<p>${cleanedLines.join("<br/>").replace(/(<br\/>){3,}/g, "<br/><br/>")}</p>`;
  const footerHtml = extraFooter ? `<p>${extraFooter}</p>` : "";
  return `${bodyHtml}${footerHtml}`;
}

function getDurationSeconds(filePath: string): number {
  const out = execSync(
    `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${filePath}"`,
    { encoding: "utf8" },
  ).trim();
  return parseFloat(out) || 0;
}

async function attachCoverByEpisodeId(
  client: SpotifyCreatorsClient,
  episodeId: number,
  coverPath: string,
  mimeType: string,
) {
  const imgBytes = fs.readFileSync(coverPath);
  const encodedMime = encodeURIComponent(mimeType);
  const token = process.env.SPOTIFY_BEARER_TOKEN;
  const sRes = await fetch(
    `https://api-v5.anchor.fm/v3/episodes/${episodeId}/images/upload/signed_url?contentType=${encodedMime}&isMumsCompatible=true`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Anchor-Client-Type": "web",
        "Anchor-API-Version": "3.8.3",
      },
    },
  );
  if (!sRes.ok) {
    throw new Error(
      `Image signedUrl failed: ${sRes.status} ${await sRes.text()}`,
    );
  }
  const { signedUrl, requestUuid } = (await sRes.json()) as {
    signedUrl: string;
    requestUuid: string;
  };
  await client.uploadBinaryToS3(signedUrl, imgBytes, mimeType);
  const pRes = await fetch(
    `https://api-v5.anchor.fm/v3/episodes/${episodeId}/images/upload/${requestUuid}/process_upload?isMumsCompatible=true`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        "Anchor-Client-Type": "web",
        "Anchor-API-Version": "3.8.3",
      },
      body: JSON.stringify({ uploadType: "episode_image", episodeId }),
    },
  );
  if (!pRes.ok) {
    throw new Error(
      `Image process failed: ${pRes.status} ${await pRes.text()}`,
    );
  }
}

async function downloadCoverIfUrl(
  coverUrl: string,
  workDir: string,
): Promise<{ path: string; mime: string } | null> {
  if (!coverUrl) return null;

  let targetUrl = coverUrl;
  const ytThumbMatch = coverUrl.match(/i\.ytimg\.com\/vi(?:_webp)?\/([^/]+)\//);
  if (ytThumbMatch) {
    const maxresUrl = `https://i.ytimg.com/vi/${ytThumbMatch[1]}/maxresdefault.jpg`;
    const check = await fetch(maxresUrl, { method: "HEAD" });
    if (check.ok) targetUrl = maxresUrl;
  }

  const res = await fetch(targetUrl);
  if (!res.ok) {
    console.warn(`Warning: Failed to download cover from ${targetUrl}`);
    return null;
  }
  const contentType = res.headers.get("content-type") || "image/jpeg";
  const ext = contentType.includes("png") ? "png" : "jpg";
  const rawDest = path.join(workDir, `cover_raw_${Date.now()}.${ext}`);
  const squareDest = path.join(workDir, `cover_sq_${Date.now()}.jpg`);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(rawDest, buf);

  // Convert non-square / letterboxed thumbnails into seamless 1280x1280 1:1 square
  try {
    const dims = execSync(
      `ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "${rawDest}"`,
      { encoding: "utf8" },
    ).trim();
    const [w, h] = dims.split("x").map(Number);
    if (w && h && Math.abs(w - h) > 10) {
      const is4x3Letterboxed = Math.abs(w / h - 4 / 3) < 0.08;
      const cropFilter = is4x3Letterboxed ? "crop=iw:iw*9/16-4," : "";
      execSync(
        `ffmpeg -y -i "${rawDest}" -filter_complex "${cropFilter}split[bg][fg];[bg]scale=1280:1280,boxblur=40:5[bg2];[fg]scale=1280:-1[fg2];[bg2][fg2]overlay=(W-w)/2:(H-h)/2" "${squareDest}"`,
        { stdio: "ignore" },
      );
      if (fs.existsSync(squareDest)) {
        fs.unlinkSync(rawDest);
        return { path: squareDest, mime: "image/jpeg" };
      }
    }
  } catch {
    // Fallback to raw image if ffprobe/ffmpeg fails
  }

  return {
    path: rawDest,
    mime: contentType.includes("png") ? "image/png" : "image/jpeg",
  };
}

async function uploadEpisode(
  client: SpotifyCreatorsClient,
  opts: {
    audioPath: string;
    title: string;
    description: string;
    coverPath?: string;
    coverMime?: string;
    status: "draft" | "schedule" | "publish";
    scheduleDate?: string;
  },
) {
  console.log(`Creating draft for: ${opts.title}`);
  const draft = await client.createEpisodeDraft();
  const episodeId = await client.getEpisodeIdFromUri(draft.episodeUri);
  const audioFileName = path.basename(opts.audioPath);

  const signedData = await client.getAudioSignedUrl(episodeId, audioFileName);
  const partUrl = signedData.signedUrlParts[0]?.url;
  if (!partUrl) throw new Error("No S3 upload part URL received");

  const sizeMB = (fs.statSync(opts.audioPath).size / 1024 / 1024).toFixed(2);
  console.log(`Uploading audio (${sizeMB} MB) to S3...`);
  const etag = await client.uploadBinaryToS3(
    partUrl,
    fs.readFileSync(opts.audioPath),
  );

  await client.processAudioUpload({
    requestUuid: signedData.requestUuid,
    episodeId,
    caption: audioFileName,
    uploadId: signedData.uploadId,
    etag,
  });

  if (opts.coverPath && fs.existsSync(opts.coverPath)) {
    console.log(`Attaching cover image...`);
    await attachCoverByEpisodeId(
      client,
      episodeId,
      opts.coverPath,
      opts.coverMime || "image/jpeg",
    );
  }

  let isPublished = false;
  let publishOn: string | null = null;
  if (opts.status === "schedule" && opts.scheduleDate) {
    isPublished = true;
    publishOn = new Date(opts.scheduleDate).toISOString();
  } else if (opts.status === "publish") {
    isPublished = true;
    publishOn = null;
  }

  const formattedDesc = opts.description.trim().startsWith("<p>")
    ? opts.description
    : `<p>${opts.description.replace(/\n/g, "<br/>")}</p>`;

  await client.updateEpisode(episodeId, {
    title: opts.title,
    description: formattedDesc,
    isPublished,
    publishOn,
    wizardDraftedToPublishOn: publishOn,
    podcastEpisodeIsExplicit: false,
    episodeType: "full",
  });

  console.log(
    `✅ Uploaded Episode ID: ${episodeId} [Status: ${opts.status}${publishOn ? ` @ ${publishOn}` : ""}]`,
  );
  return episodeId;
}

async function refreshSpotifyTokenIfNeeded() {
  const refreshToken = (process.env.SPOTIFY_REFRESH_TOKEN || "").trim();
  if (!refreshToken) return;
  try {
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: "05a1371ee5194c27860b3ff3ff3979d2",
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        access_token?: string;
        refresh_token?: string;
      };
      if (data.access_token) {
        process.env.SPOTIFY_BEARER_TOKEN = data.access_token;
        console.log("✅ Auto-refreshed SPOTIFY_BEARER_TOKEN via refresh_token");
      }
    }
  } catch (e: any) {
    console.warn("⚠️ Token auto-refresh skipped:", e?.message || e);
  }
}

async function run() {
  await refreshSpotifyTokenIfNeeded();
  const mode = (process.env.INPUT_MODE || "single").trim();
  const rawUrls = (process.env.INPUT_URLS || "").trim();
  const defaultTitle = (process.env.INPUT_TITLE || "").trim();
  const defaultDesc = (process.env.INPUT_DESCRIPTION || "").trim();
  const defaultCoverUrl = (process.env.INPUT_COVER_URL || "").trim();
  const defaultStatus = (process.env.INPUT_STATUS || "draft").trim() as
    "draft" | "schedule" | "publish";
  const defaultSchedule = (process.env.INPUT_SCHEDULE_DATE || "").trim();
  const quality = (process.env.INPUT_AUDIO_QUALITY || "5").trim();
  const extractTimeline =
    (process.env.INPUT_EXTRACT_TIMELINE || "true").trim() === "true";
  const startIndex = process.env.INPUT_START_INDEX
    ? parseInt(process.env.INPUT_START_INDEX, 10)
    : undefined;
  const endIndex = process.env.INPUT_END_INDEX
    ? parseInt(process.env.INPUT_END_INDEX, 10)
    : undefined;

  if (!rawUrls) {
    throw new Error("INPUT_URLS is required");
  }

  const workDir = "/tmp/cloud_podcast_work";
  fs.mkdirSync(workDir, { recursive: true });
  const client = new SpotifyCreatorsClient();

  if (mode === "batch") {
    const items: BatchEpisodeInput[] = JSON.parse(rawUrls);
    console.log(`Running BATCH mode for ${items.length} episodes...`);
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      console.log(`\n=== [${i + 1}/${items.length}] ${it.url} ===`);
      try {
        const audioPath = path.join(workDir, `batch_${i}.mp3`);
        const meta =
          !it.title || (!it.description && extractTimeline)
            ? getVideoMetadata(it.url)
            : null;
        downloadAudio(it.url, audioPath, quality);
        const title = it.title || meta?.title || "حلقة صوتية جديدة";
        const desc =
          it.description ||
          (extractTimeline && meta?.description
            ? formatYtDescriptionWithTimeline(meta.description, defaultDesc)
            : defaultDesc || title);
        const cover = await downloadCoverIfUrl(
          it.coverUrl || defaultCoverUrl,
          workDir,
        );
        await uploadEpisode(client, {
          audioPath,
          title,
          description: desc,
          coverPath: cover?.path,
          coverMime: cover?.mime,
          status: it.status || defaultStatus,
          scheduleDate: it.scheduleDate || defaultSchedule,
        });
      } catch (err: any) {
        console.error(
          `⚠️ Skipping [${i + 1}/${items.length}] ${it.url}: ${err?.message || err}`,
        );
      }
    }
  } else if (mode === "playlist") {
    console.log(
      `Running PLAYLIST mode for ${rawUrls} (range: ${startIndex || 1}..${endIndex || "end"})...`,
    );
    const existingTitles = new Set<string>();
    try {
      for (let p = 1; p <= 4; p++) {
        const pageRes = await client.listEpisodes(p, 50);
        for (const ep of pageRes.items) {
          if (ep.title) existingTitles.add(ep.title.trim());
        }
        if (p >= pageRes.totalPages) break;
      }
      console.log(
        `Loaded ${existingTitles.size} existing titles for deduplication.`,
      );
    } catch (e) {
      console.warn(
        "Could not fetch existing titles for dedup:",
        (e as Error).message,
      );
    }

    const entries = getPlaylistUrls(rawUrls, startIndex, endIndex);
    console.log(`Found ${entries.length} playlist items to process.`);
    const sharedCover =
      defaultCoverUrl && defaultCoverUrl !== "auto"
        ? await downloadCoverIfUrl(defaultCoverUrl, workDir)
        : null;

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (existingTitles.has(entry.title.trim())) {
        console.log(
          `\n⏭️ [${i + 1}/${entries.length}] Skipping already uploaded: ${entry.title}`,
        );
        continue;
      }
      console.log(
        `\n=== [${i + 1}/${entries.length}] #${entry.index}: ${entry.title} ===`,
      );
      const meta = getVideoMetadata(entry.url);
      const title = meta.title || entry.title;
      if (existingTitles.has(title.trim())) {
        console.log(`⏭️ Skipping already uploaded: ${title}`);
        continue;
      }
      const audioPath = path.join(workDir, `pl_${entry.index}.mp3`);
      downloadAudio(entry.url, audioPath, quality);

      const desc = extractTimeline
        ? formatYtDescriptionWithTimeline(meta.description, defaultDesc)
        : defaultDesc || title;

      let cover = sharedCover;
      if (!cover && defaultCoverUrl === "auto" && meta.thumbnail) {
        cover = await downloadCoverIfUrl(meta.thumbnail, workDir);
      }

      await uploadEpisode(client, {
        audioPath,
        title,
        description: desc,
        coverPath: cover?.path,
        coverMime: cover?.mime,
        status: defaultStatus,
        scheduleDate: defaultSchedule,
      });
      // Clean up mp3 to save disk space on long playlists
      if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
    }
  } else if (mode === "merge") {
    // Supports either comma/newline URLs OR a playlist URL with start/end
    const urls = rawUrls.includes("list=")
      ? getPlaylistUrls(rawUrls, startIndex, endIndex).map((e) => e.url)
      : rawUrls
          .split(/[\n,]+/)
          .map((u) => u.trim())
          .filter(Boolean);

    console.log(`Running MERGE mode for ${urls.length} URLs...`);
    const concatLines: string[] = [];
    const chapters: string[] = [];
    let offset = 0;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const audioPath = path.join(workDir, `part_${i}.mp3`);
      try {
        const meta = getVideoMetadata(url);
        downloadAudio(url, audioPath, quality);
        const dur = getDurationSeconds(audioPath);
        chapters.push(`${formatTime(offset)} ${meta.title}`);
        offset += dur;
        concatLines.push(`file '${audioPath.replace(/'/g, "'\\''")}'`);
      } catch (err: any) {
        console.warn(
          `⚠️ Skipping part ${i + 1}/${urls.length} (${url}): ${err?.message || err}`,
        );
      }
    }

    if (concatLines.length === 0) {
      throw new Error("No audio parts downloaded for merge");
    }

    const listPath = path.join(workDir, "concat.txt");
    const mergedPath = path.join(workDir, "merged_episode.mp3");
    fs.writeFileSync(listPath, concatLines.join("\n"));
    execSync(
      `ffmpeg -y -f concat -safe 0 -i "${listPath}" -c copy "${mergedPath}"`,
      { stdio: "inherit" },
    );

    const timelineHtml = `<p>${chapters.join("<br/>")}</p>`;
    const extraDesc = defaultDesc
      ? `<p>${defaultDesc.replace(/\n/g, "<br/>")}</p>`
      : "";
    const hasExistingTimeline =
      defaultDesc.includes("00:00:00") ||
      defaultDesc.includes("قائمة الانتقال السريع");
    const finalDesc = hasExistingTimeline
      ? extraDesc
      : `${timelineHtml}${extraDesc}`;
    const cover = await downloadCoverIfUrl(defaultCoverUrl, workDir);

    await uploadEpisode(client, {
      audioPath: mergedPath,
      title: defaultTitle || "حلقة مجمعة",
      description: finalDesc,
      coverPath: cover?.path,
      coverMime: cover?.mime,
      status: defaultStatus,
      scheduleDate: defaultSchedule,
    });
  } else {
    // single mode
    const urls = rawUrls
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    console.log(`Running SINGLE mode for ${urls.length} URL(s)...`);
    const sharedCover =
      defaultCoverUrl && defaultCoverUrl !== "auto"
        ? await downloadCoverIfUrl(defaultCoverUrl, workDir)
        : null;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const meta = getVideoMetadata(url);
      const audioPath = path.join(workDir, `single_${i}.mp3`);
      downloadAudio(url, audioPath, quality);
      const title =
        urls.length === 1 && defaultTitle ? defaultTitle : meta.title;
      const desc =
        extractTimeline && meta.description
          ? formatYtDescriptionWithTimeline(meta.description, defaultDesc)
          : defaultDesc || title;
      let cover = sharedCover;
      if (!cover && defaultCoverUrl === "auto" && meta.thumbnail) {
        cover = await downloadCoverIfUrl(meta.thumbnail, workDir);
      }
      await uploadEpisode(client, {
        audioPath,
        title,
        description: desc,
        coverPath: cover?.path,
        coverMime: cover?.mime,
        status: defaultStatus,
        scheduleDate: defaultSchedule,
      });
    }
  }

  console.log("\n🎉 Cloud runner finished successfully!");
}

run().catch((err) => {
  console.error("❌ Cloud runner failed:", err);
  process.exit(1);
});
