#!/usr/bin/env bun
import { SpotifyCreatorsClient } from "./client";

const client = new SpotifyCreatorsClient();

const args = process.argv.slice(2);
const command = args[0];

function printHelp() {
  console.log(`
🎧 Spotify for Creators - Automation CLI (Bun Powered)

Commands:
  list [page] [pageSize]
    Lists episodes from Spotify Creators.
    Example: bun run src/cli.ts list 1 5

  upload <audioPath> <title> <description> [--schedule="2026-11-20T10:00:00Z"] [--cover="path.jpg"] [--publish]
    Creates, uploads, and configures a new episode.
    Example: bun run src/cli.ts upload ./sample.mp3 "سورة الغاشية" "تفسير السعدي" --schedule="2026-11-20T12:00:00Z"

  schedule <episodeId> <isoTimestamp>
    Schedules an existing draft episode.
    Example: bun run src/cli.ts schedule 128708076 "2026-11-25T14:30:00Z"

  draft <episodeId>
    Reverts an episode back to draft status.
    Example: bun run src/cli.ts draft 128708076

  cover <webEpisodeId> <imagePath>
    Uploads and attaches a cover image to an episode.
    Example: bun run src/cli.ts cover e3rmc1c ./cover.jpg

  info <episodeId>
    Fetches full overview data for an episode.
    Example: bun run src/cli.ts info 128708076
`);
}

async function main() {
  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return;
  }

  try {
    switch (command) {
      case "list": {
        const page = parseInt(args[1] || "1", 10);
        const pageSize = parseInt(args[2] || "5", 10);
        console.log(`Fetching episodes (page ${page}, size ${pageSize})...`);
        const res = await client.listEpisodes(page, pageSize);
        console.log(
          `Total episodes: ${res.totalItems} (Total pages: ${res.totalPages})\n`,
        );
        res.items.forEach((item, idx) => {
          console.log(`[${idx + 1}] ID: ${item.episodeId} | URI: ${item.uri}`);
          console.log(`    Title: ${item.title}`);
          console.log(`    Asset: ${item.asset?.downloadUrl || "N/A"}`);
          console.log(
            `    Duration: ${item.asset?.lengthMs ? Math.round(item.asset.lengthMs / 1000) + "s" : "N/A"}`,
          );
          console.log(
            `-------------------------------------------------------------------`,
          );
        });
        break;
      }

      case "info": {
        const episodeId = args[1];
        if (!episodeId) throw new Error("Please specify episodeId");
        const overview = await client.getEpisodeOverview(episodeId);
        console.log(JSON.stringify(overview, null, 2));
        break;
      }

      case "schedule": {
        const episodeId = args[1];
        const publishOn = args[2];
        if (!episodeId || !publishOn)
          throw new Error("Usage: schedule <episodeId> <isoTimestamp>");
        console.log(`Scheduling episode ${episodeId} for ${publishOn}...`);
        const res = await client.scheduleEpisode(episodeId, publishOn);
        console.log("Episode scheduled successfully:", res);
        break;
      }

      case "draft": {
        const episodeId = args[1];
        if (!episodeId) throw new Error("Usage: draft <episodeId>");
        console.log(`Reverting episode ${episodeId} to draft...`);
        const res = await client.unpublishToDraft(episodeId);
        console.log("Episode reverted to draft:", res);
        break;
      }

      case "cover": {
        const webEpisodeId = args[1];
        const imagePath = args[2];
        if (!webEpisodeId || !imagePath)
          throw new Error("Usage: cover <webEpisodeId> <imagePath>");
        console.log(`Uploading cover image ${imagePath} to ${webEpisodeId}...`);
        const res = await client.uploadCoverImage(webEpisodeId, imagePath);
        console.log("Cover image uploaded:", res);
        break;
      }

      case "upload": {
        const audioPath = args[1];
        const title = args[2];
        const description = args[3] || "";
        if (!audioPath || !title) {
          throw new Error(
            "Usage: upload <audioPath> <title> <description> [--schedule=ISO] [--cover=PATH] [--publish]",
          );
        }

        let scheduleDate: string | undefined;
        let coverImagePath: string | undefined;
        let publishImmediately = false;

        for (const opt of args.slice(4)) {
          if (opt.startsWith("--schedule=")) {
            scheduleDate = opt.split("=")[1];
          } else if (opt.startsWith("--cover=")) {
            coverImagePath = opt.split("=")[1];
          } else if (opt === "--publish") {
            publishImmediately = true;
          }
        }

        const result = await client.createFullEpisode({
          audioFilePath: audioPath,
          title,
          description,
          coverImagePath,
          scheduleDate,
          publishImmediately,
        });

        console.log("\nResult:\n", JSON.stringify(result, null, 2));
        break;
      }

      default:
        console.error(`Unknown command: ${command}`);
        printHelp();
        process.exit(1);
    }
  } catch (err: any) {
    console.error(`\n❌ Error:`, err.message);
    process.exit(1);
  }
}

main();
