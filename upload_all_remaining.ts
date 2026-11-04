import { SpotifyCreatorsClient } from "./src";
import fs from "fs";
import path from "path";

const dir = "/media/adham/6EC057F1C057BE51/sa3dee";
const coverPath = path.join(dir, "cover.jpeg");

if (!fs.existsSync(coverPath)) {
  console.error("Cover image not found at:", coverPath);
  process.exit(1);
}

const client = new SpotifyCreatorsClient();

async function run() {
  console.log("Fetching standard description template from Episode 86...");
  const ep86 = await client.getEpisodeOverview(125967535);
  const description = ep86.description || "";

  // Parse files
  const files = fs.readdirSync(dir);
  const episodes = files
    .filter(f => /^\d{3}\s*-\s*\d+/.test(f) && f.endsWith(".mp3"))
    .map(f => {
      const numMatch = f.match(/^(\d{3})\s*-\s*(\d+)/);
      const num = numMatch ? parseInt(numMatch[1], 10) : 0;
      const surahMatch = f.match(/(سورة\s+[^\.]+)/);
      const surahName = surahMatch ? surahMatch[1].trim() : "";
      const title = `${numMatch ? numMatch[1] : "" } - التفسير الصوتي : تفسير السعدي ${surahName}`;
      return {
        num,
        filename: f,
        filePath: path.join(dir, f),
        title
      };
    })
    .filter(ep => ep.num >= 89 && ep.num <= 114)
    .sort((a, b) => a.num - b.num);

  console.log(`Starting batch upload of ${episodes.length} episodes (from 89 to 114) as DRAFTS...\n`);

  for (let i = 0; i < episodes.length; i++) {
    const ep = episodes[i];
    console.log(`================================================================`);
    console.log(`[${i + 1}/${episodes.length}] Processing Episode ${ep.num}: ${ep.title}`);
    console.log(`File: ${ep.filename}`);

    try {
      const result = await client.createFullEpisode({
        audioFilePath: ep.filePath,
        title: ep.title,
        description,
        coverImagePath: coverPath,
        episodeNumber: ep.num,
        episodeType: "full",
        isExplicit: false,
        publishImmediately: false, // Remains draft
      });

      console.log(`✅ Success for Episode ${ep.num}! Episode ID: ${result.episodeId} (WebID: ${result.webEpisodeId})\n`);
      // Small pause between episodes
      await new Promise(r => setTimeout(r, 2000));
    } catch (err: any) {
      console.error(`❌ Failed Episode ${ep.num}:`, err.message);
      // Wait a moment and continue
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  console.log("\n🎉 All remaining episodes (89 to 114) processed!");
}

run().catch(console.error);
