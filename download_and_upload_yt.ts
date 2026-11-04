import { SpotifyCreatorsClient } from "./src";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const bannaCoverPath = "/home/adham/Downloads/banna.png";
const client = new SpotifyCreatorsClient();
const tmpDir = "/tmp/yt_audios";

const videos = [
  {
    url: "https://youtu.be/OVQPFraLVo0",
    idStr: "OVQPFraLVo0",
    title: "سورة النور تلاوة خاشعة نادرة - الشيخ محمود علي البنا",
    speaker: "banna",
    scheduleDate: new Date("2026-11-23T12:00:00Z"),
    hashtags:
      "#محمود_علي_البنا #سورة_النور #القران_الكريم #تلاوة_خاشعة #تلاوات_نادرة #تلاوة_مبكية #قران #صوتيات_اسلامية #محبي_القران #اهل_القران #تجويد #ترتيل #اذاعة_القران_الكريم #مصر #تلاوة_تاريخية #استماع_للقران #خشوع #طمأنينة #راحة_نفسية #نور_القران #ايات_قرانية #صدقة_جارية",
  },
  {
    url: "https://youtu.be/wVEgiGiGoaE",
    idStr: "wVEgiGiGoaE",
    title: "قل إني أخاف إن عصيت ربي عذاب يوم عظيم - الشيخ أحمد بن طالب",
    speaker: "talib",
    scheduleDate: new Date("2026-11-24T12:00:00Z"),
    hashtags:
      "#احمد_بن_طالب #الشيخ_احمد_بن_طالب #الحرم_النبوي #المدينة_المنورة #تلاوة_خاشعة #قل_اني_اخاف_ان_عصيت_ربي #قران_كريم #تلاوات_مؤثرة #خشوع #طمأنينة #صلاة_التهجد #تراويح #صوتيات_اسلامية #محبي_القران #ايات_قرانية #تلاوة_هادئة #راحة_نفسية #نور_دربي #صدقة_جارية",
  },
  {
    url: "https://youtu.be/v9aZWQZLBb0",
    idStr: "v9aZWQZLBb0",
    title:
      "سورة المجادلة تلاوة نادرة خاشعة من تسجيلات الإذاعة المصرية - الشيخ محمود علي البنا",
    speaker: "banna",
    scheduleDate: new Date("2026-11-25T12:00:00Z"),
    hashtags:
      "#محمود_علي_البنا #سورة_المجادلة #تلاوة_نادرة #تسجيلات_الإذاعة_المصرية #القران_الكريم #تلاوات_خاشعة #قران_مصر #عمالقة_التلاوة #الجيل_الذهبي #تجويد #ترتيل #صوت_جميل #اذاعة_القران_الكريم #خشوع #طمأنينة #ايات_بينات #راحة_نفسية #صدقة_جارية",
  },
  {
    url: "https://www.youtube.com/watch?v=mLzBIlHxAUg",
    idStr: "mLzBIlHxAUg",
    title:
      "سورة البقرة (وأتموا الحج والعمرة لله) تلاوة نادرة - الشيخ محمود علي البنا",
    speaker: "banna",
    scheduleDate: new Date("2026-11-26T12:00:00Z"),
    hashtags:
      "#محمود_علي_البنا #سورة_البقرة #واتموا_الحج_والعمرة_لله #تلاوة_نادرة #تلاوات_خاشعة #القران_الكريم #تجويد #ترتيل #اذاعة_القران_الكريم #عمالقة_القراء #الشيخ_محمود_علي_البنا #خشوع #طمأنينة #ايات_الحج #راحة_القلوب #صدقة_جارية",
  },
  {
    url: "https://youtu.be/rCRpfdSaH3w",
    idStr: "rCRpfdSaH3w",
    title: "سورة الأنبياء تلاوة نادرة من قرآن السهرة - الشيخ محمود علي البنا",
    speaker: "banna",
    scheduleDate: new Date("2026-11-27T12:00:00Z"),
    hashtags:
      "#محمود_علي_البنا #سورة_الأنبياء #قرآن_السهرة #تلاوات_نادرة #تلاوة_خاشعة #القران_الكريم #نوادر_التلاوات #اذاعة_القران_الكريم_من_القاهرة #تجويد #ترتيل #عمالقة_التلاوة #طمأنينة #خشوع #راحة_نفسية #صدقة_جارية",
  },
];

async function run() {
  console.log(
    `Starting process for ${videos.length} YouTube recitation episodes...\n`,
  );

  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    const outputFile = path.join(tmpDir, `${v.idStr}.mp3`);

    console.log(
      `================================================================`,
    );
    console.log(`[${i + 1}/${videos.length}] Processing: ${v.title}`);
    console.log(`YouTube URL: ${v.url}`);
    console.log(`Scheduled for: ${v.scheduleDate.toISOString()}`);

    // 1. Download medium audio with yt-dlp
    if (!fs.existsSync(outputFile)) {
      console.log(`📥 Downloading audio with yt-dlp (medium quality)...`);
      execSync(
        `/home/adham/.local/bin/yt-dlp -f "ba/b" --extract-audio --audio-format mp3 --audio-quality 5 -o "${outputFile}" "${v.url}"`,
        { stdio: "inherit" },
      );
    } else {
      console.log(`Audio already downloaded at ${outputFile}`);
    }

    const coverToUse = v.speaker === "banna" ? bannaCoverPath : undefined;
    if (coverToUse) {
      console.log(`🖼️ Using cover image: ${coverToUse}`);
    } else {
      console.log(`🖼️ No cover image (will inherit show cover).`);
    }

    // 2. Upload to Spotify
    console.log(`🚀 Uploading to Spotify for Creators...`);
    const draft = await client.createEpisodeDraft();
    const episodeId = await client.getEpisodeIdFromUri(draft.episodeUri);
    const audioFileName = path.basename(outputFile);

    const signedData = await client.getAudioSignedUrl(episodeId, audioFileName);
    const partUrl = signedData.signedUrlParts[0]?.url;
    if (!partUrl) throw new Error("No S3 upload part URL received");

    const audioBytes = fs.readFileSync(outputFile);
    const etag = await client.uploadBinaryToS3(partUrl, audioBytes);

    await client.processAudioUpload({
      requestUuid: signedData.requestUuid,
      episodeId,
      caption: audioFileName,
      uploadId: signedData.uploadId,
      etag,
    });

    // 3. Upload cover if available
    if (coverToUse && fs.existsSync(coverToUse)) {
      console.log(`Uploading cover image to episode ${episodeId}...`);
      const imgBytes = fs.readFileSync(coverToUse);
      const sRes = await fetch(
        `https://api-v5.anchor.fm/v3/episodes/${episodeId}/images/upload/signed_url?contentType=image%2Fpng&isMumsCompatible=true`,
        {
          headers: {
            Authorization: `Bearer ${process.env.SPOTIFY_BEARER_TOKEN}`,
            "Anchor-Client-Type": "web",
            "Anchor-API-Version": "3.8.3",
          },
        },
      );
      const { signedUrl, requestUuid } = await sRes.json();
      await client.uploadBinaryToS3(signedUrl, imgBytes, "image/png");
      await fetch(
        `https://api-v5.anchor.fm/v3/episodes/${episodeId}/images/upload/${requestUuid}/process_upload?isMumsCompatible=true`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.SPOTIFY_BEARER_TOKEN}`,
            "Content-Type": "application/json",
            "Anchor-Client-Type": "web",
            "Anchor-API-Version": "3.8.3",
          },
          body: JSON.stringify({ uploadType: "episode_image", episodeId }),
        },
      );
    }

    // 4. Update metadata and schedule
    console.log(
      `Setting title, description, and scheduling for ${v.scheduleDate.toISOString()}...`,
    );
    await client.updateEpisode(episodeId, {
      title: v.title,
      description: `<p>${v.hashtags}</p>`,
      isPublished: true,
      publishOn: v.scheduleDate.toISOString(),
      wizardDraftedToPublishOn: v.scheduleDate.toISOString(),
      podcastEpisodeIsExplicit: false,
      episodeType: "full",
    });

    console.log(`✅ Success for "${v.title}"! Episode ID: ${episodeId}\n`);
  }

  console.log(
    "🎉 All YouTube recitations downloaded, uploaded, and scheduled successfully!",
  );
}

run().catch(console.error);
