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

const parts = [
  {
    partNumber: 27,
    filename: "تفسير_السعدي_جزء_الذاريات_كامل.mp3",
    title: "التفسير الصوتي : تفسير السعدي جزء الذاريات كامل",
    scheduleDate: new Date("2026-11-19T12:00:00Z"),
  },
  {
    partNumber: 28,
    filename: "تفسير_السعدي_جزء_قد_سمع_كامل.mp3",
    title: "التفسير الصوتي : تفسير السعدي جزء قد سمع كامل",
    scheduleDate: new Date("2026-11-20T12:00:00Z"),
  },
  {
    partNumber: 29,
    filename: "تفسير_السعدي_جزء_تبارك_كامل.mp3",
    title: "التفسير الصوتي : تفسير السعدي جزء تبارك كامل",
    scheduleDate: new Date("2026-11-21T12:00:00Z"),
  },
  {
    partNumber: 30,
    filename: "تفسير_السعدي_جزء_عم_كامل.mp3",
    title: "التفسير الصوتي : تفسير السعدي جزء عم كامل",
    scheduleDate: new Date("2026-11-22T12:00:00Z"),
  },
];

async function run() {
  console.log("Fetching description template from Episode 86...");
  const ep86 = await client.getEpisodeOverview(125967535);
  const description = ep86.description || "";

  console.log(`Starting upload of ${parts.length} compilation parts...\n`);

  for (let i = 0; i < parts.length; i++) {
    const item = parts[i];
    const filePath = path.join(dir, item.filename);

    console.log(
      `================================================================`,
    );
    console.log(`[${i + 1}/${parts.length}] Uploading Part: ${item.title}`);
    console.log(`File: ${filePath}`);
    console.log(`Scheduled for: ${item.scheduleDate.toISOString()}`);

    try {
      const result = await client.createFullEpisode({
        audioFilePath: filePath,
        title: item.title,
        description,
        coverImagePath: coverPath,
        scheduleDate: item.scheduleDate,
        episodeType: "full",
        isExplicit: false,
      });

      console.log(
        `✅ Success for "${item.title}"! Episode ID: ${result.episodeId} (${result.status})\n`,
      );
    } catch (err: any) {
      console.error(`❌ Failed to upload ${item.title}:`, err.message);
    }
  }

  console.log("🎉 All compilation parts uploaded and scheduled!");
}

run().catch(console.error);
