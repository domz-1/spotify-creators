import { SpotifyCreatorsClient } from "./src";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const audioDir = "/home/adham/Downloads/OthmanAlkamees_Arbaeen_Audio";
const outputFile = "/home/adham/Downloads/OthmanAlkamees_Arbaeen_Full.mp3";
const concatListFile = "/tmp/arbaeen_concat_list.txt";

const client = new SpotifyCreatorsClient();

// Format seconds into HH:MM:SS or MM:SS
function formatTimestamp(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = Math.floor(totalSeconds % 60);

  const hh = hours > 0 ? `${hours.toString().padStart(2, "0")}:` : "";
  const mm = minutes.toString().padStart(2, "0");
  const ss = seconds.toString().padStart(2, "0");

  return `${hh}${mm}:${ss}`;
}

async function run() {
  console.log("Reading Arbaeen files...");
  const allFiles = fs.readdirSync(audioDir);
  const mp3Files = allFiles
    .filter((f) => f.endsWith(".mp3") && /^\d+/.test(f))
    .sort((a, b) => {
      const numA = parseInt(a.match(/^(\d+)/)?.[1] || "0", 10);
      const numB = parseInt(b.match(/^(\d+)/)?.[1] || "0", 10);
      return numA - numB;
    });

  console.log(`Found ${mp3Files.length} MP3 files.`);

  // Calculate durations and build timeline
  let currentOffset = 0;
  const timeline: Array<{
    timestamp: string;
    title: string;
    hadithNum: number;
  }> = [];
  const concatLines: string[] = [];

  for (let i = 0; i < mp3Files.length; i++) {
    const filename = mp3Files[i];
    const fullPath = path.join(audioDir, filename);

    // Escape single quotes for ffmpeg concat
    concatLines.push(`file '${fullPath.replace(/'/g, "'\\''")}'`);

    // Clean title from filename
    // e.g. "01 - 1 من 42 - إنما الأعمال بالنيات وإنما لكل امرئ ما نوى I الشيخ د. عثمان الخميس I ا.mp3"
    let cleanTitle = filename.replace(/\.mp3$/, "");
    const hadithMatch = cleanTitle.match(
      /^(\d+)\s*-\s*\d+\s*من\s*\d+\s*-\s*(.+)/,
    );
    let titleSnippet = "";
    let hadithNum = i + 1;

    if (hadithMatch) {
      hadithNum = parseInt(hadithMatch[1], 10);
      let rest = hadithMatch[2];
      // strip "I الشيخ د. عثمان الخميس..."
      rest = rest.split(/[I⧸]/)[0].trim();
      titleSnippet = rest;
    } else {
      titleSnippet = cleanTitle.split(/[I⧸]/)[0].trim();
    }

    const timestampStr = formatTimestamp(currentOffset);
    timeline.push({
      hadithNum,
      timestamp: timestampStr,
      title: titleSnippet,
    });

    // Get duration via ffprobe
    const durationCmd = `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${fullPath}"`;
    const durStr = execSync(durationCmd, { encoding: "utf8" }).trim();
    const duration = parseFloat(durStr);
    currentOffset += duration;
  }

  console.log(
    `Total combined duration: ${formatTimestamp(currentOffset)} (${Math.round(currentOffset)}s)`,
  );

  // Write concat list
  fs.writeFileSync(concatListFile, concatLines.join("\n"));

  // Concatenate using ffmpeg
  if (!fs.existsSync(outputFile)) {
    console.log(`Concatenating files into ${outputFile}...`);
    execSync(
      `ffmpeg -y -f concat -safe 0 -i "${concatListFile}" -c copy "${outputFile}"`,
      {
        stdio: "inherit",
      },
    );
    console.log("Concatenation complete!");
  } else {
    console.log(`Full audio file already exists at ${outputFile}`);
  }

  // Build Description HTML
  let descriptionHtml =
    "<p><strong>شرح الأربعين النووية كاملة (42 حديثاً) - فضيلة الشيخ د. عثمان بن محمد الخميس</strong></p>";
  descriptionHtml +=
    "<p>مجمعة كاملة في حلقة واحدة مع الفهرس الزمني الدقيق لكل حديث:</p><p>";

  for (const item of timeline) {
    descriptionHtml += `${item.timestamp} الحديث ${item.hadithNum}: ${item.title}<br/>`;
  }
  descriptionHtml += "</p>";

  const hashtags = `
<p>
#عثمان_الخميس #الأربعين_النووية #الحديث_النبوي #شرح_الأربعين_النووية #الشيخ_عثمان_الخميس #دروس_دينية #السنة_النبوية #صحيح_البخاري #صحيح_مسلم #علم_الحديث #فقه #عقيدة #سنة #حديث_شريف #طريق_الجنة #علم_نافع #محاضرات_دينية #طلب_العلم #فتاوى #صوتيات_اسلامية #بودكاست_ديني #صدقة_جارية
</p>
  `.trim();

  descriptionHtml += hashtags;

  const episodeTitle = "شرح الأربعين النووية كاملة - الشيخ د. عثمان الخميس";
  // Schedule on Nov 29, 2026 at 12:00 UTC (14:00 Cairo)
  // Last recitation was on Nov 27, 2026. Nov 28 is the skipped blank day.
  const scheduleDate = new Date("2026-11-29T12:00:00Z");

  console.log(`\nReady to upload to Spotify Creators:`);
  console.log(`Title: ${episodeTitle}`);
  console.log(`Schedule: ${scheduleDate.toISOString()}`);
  console.log(
    `File: ${outputFile} (Size: ${(fs.statSync(outputFile).size / (1024 * 1024)).toFixed(2)} MB)`,
  );

  // Upload to Spotify
  console.log("\n1. Creating episode draft...");
  const draft = await client.createEpisodeDraft();
  const episodeId = await client.getEpisodeIdFromUri(draft.episodeUri);
  const audioFileName = path.basename(outputFile);

  console.log("2. Requesting S3 upload URL...");
  const signedData = await client.getAudioSignedUrl(episodeId, audioFileName);
  const partUrl = signedData.signedUrlParts[0]?.url;
  if (!partUrl) throw new Error("No S3 upload part URL received");

  console.log("3. Uploading binary to S3 (this may take a few minutes)...");
  const audioBytes = fs.readFileSync(outputFile);
  const etag = await client.uploadBinaryToS3(partUrl, audioBytes);

  console.log("4. Processing audio upload...");
  await client.processAudioUpload({
    requestUuid: signedData.requestUuid,
    episodeId,
    caption: audioFileName,
    uploadId: signedData.uploadId,
    etag,
  });

  console.log("5. Updating title, timeline description, and scheduling...");
  await client.updateEpisode(episodeId, {
    title: episodeTitle,
    description: descriptionHtml,
    isPublished: true,
    publishOn: scheduleDate.toISOString(),
    wizardDraftedToPublishOn: scheduleDate.toISOString(),
    podcastEpisodeIsExplicit: false,
    episodeType: "full",
  });

  console.log(
    `\n🎉 Success! Episode ${episodeId} uploaded and scheduled successfully for ${scheduleDate.toISOString()}!`,
  );
}

run().catch(console.error);
