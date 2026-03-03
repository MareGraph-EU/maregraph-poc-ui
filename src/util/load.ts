import { extractDatasets } from "./DatasetExtractor";
import { DcatApClient } from "./DcatApLoader";
import { LdesDcatApMaterializer } from "./LdesDcatApLoader";
import { extractPipelines } from "./PipelineExtractor";
import { Feed } from "./types";

export async function* loadDcatApMembers(feed: Feed) {
  for await (const dataset of extractDatasets(feed)) {
    console.log("Dataset:", JSON.stringify(dataset, null, 2));
    yield (dataset)
  }
};

export async function* loadFeed(feed: Feed) {

  if (feed.isLdesFeed) {
    const materializer = new LdesDcatApMaterializer({ preferLang: ["nl", "en"] });
    materializer.materialize(feed.url)
  } else {
    const loader = new DcatApClient({ preferLang: ["nl", "en"] });
    loader.loadAllDatasets(feed.url)
  }

}