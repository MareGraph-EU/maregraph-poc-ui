import { useEffect, useState } from 'react';
import { Database, Network, RefreshCw } from 'lucide-react';
import { DataPortalPage } from './components/DataPortalPage';
import type { Dataset, Feed, Profile } from './util/types';
import { loadDcatApMembers } from './util/load';
import { getCatalogOrFeed, fetchNextLdesPage } from './util/util';;
import { TreeQueryPage } from './components/TreeQueryPage';
import { DataReplicationPage } from './components/DataReplicationPage';

type Page = 'data-portal' | 'tree-query' | 'data-replication';

const dcatApFeedUrl = "https://maregraph.vliz.be/catalog"

const STATIC_DATASETS: Dataset[] = [
  {
    id: "https://ldes.ilabt.imec.be/aphia-mirror",
    title: "Aphia LDES Feed (mirror)",
    description: "Live mirrored Aphia LDES feed applying a B+Tree indexing strategy",
    type: "http://www.w3.org/ns/dcat#DataService",
    keyword: "LDES",
    feedId: dcatApFeedUrl,
    distribution: [
      {
        accessURL: "https://ldes.ilabt.imec.be/aphia-mirror"
      }
    ]
  },
  {
    id: "https://ldes.ilabt.imec.be/marine-regions-mirror",
    title: "Marine Regions LDES Feed (mirror)",
    description: "Live mirrored Marine Regions LDES feed applying a B+Tree indexing strategy",
    type: "http://www.w3.org/ns/dcat#DataService",
    keyword: "LDES",
    feedId: dcatApFeedUrl,
    distribution: [
      {
        accessURL: "https://ldes.ilabt.imec.be/marine-regions-mirror"
      }
    ]
  },
  {
    id: "https://ldes.ilabt.imec.be/eurobis-geo-tree",
    title: "Eurobis Geospatial TREE Interface",
    description: "Geospatial R-Tree indexing of an Eurobis dataset, namely the WoRMS type locality distributions (https://eurobis.org/id/dataprovider/5184)",
    type: "http://www.w3.org/ns/dcat#DataService",
    keyword: "TREE",
    feedId: dcatApFeedUrl,
    distribution: [
      {
        accessURL: "https://ldes.ilabt.imec.be/eurobis-geo-tree"
      }
    ]
  }
];

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>('data-portal');

  const [profiles, setProfiles] = useState<Profile[]>([])

  const [dcatApFeeds, setDcatApFeeds] = useState<Feed[]>([])

  const [datasets, setDatasets] = useState<Dataset[]>(STATIC_DATASETS);

  useEffect(() => {
    async function runInit() {
      await loadAndSetDcatApFeedAndDatasets(dcatApFeedUrl)
    }

    runInit()
    return () => { };
  }, []);

  const loadAndSetDcatApFeedAndDatasets = async (feedUrl: string) => {
    console.log('Updating feed and loading datasets of', feedUrl);
    const datasetFeed = await getCatalogOrFeed(feedUrl);
    if (!datasetFeed) return;

    datasetFeed.loading = true;
    setDcatApFeeds(prev => {
      const existing = prev.find(f => f.id === datasetFeed.id);
      if (existing) return prev;
      return [...prev, datasetFeed];
    });

    try {
      for await (const loadedDataset of loadDcatApMembers(datasetFeed)) {
        setDatasets(prevDatasets => {
          const updatedDatasets = [...prevDatasets];
          const matchingDatasetIndex = updatedDatasets.findIndex(d => d.id === loadedDataset.id);

          if (matchingDatasetIndex !== -1) {
            const matchingDataset = { ...updatedDatasets[matchingDatasetIndex] };
            if (matchingDataset.distribution) {
              const newDists = loadedDataset.distribution?.filter((d: any) =>
                !matchingDataset.distribution!.some((existing: any) => existing.accessURL === d.accessURL)
              ) || [];
              matchingDataset.distribution = [...matchingDataset.distribution, ...newDists];
            } else {
              matchingDataset.distribution = loadedDataset.distribution;
            }
            updatedDatasets[matchingDatasetIndex] = matchingDataset;
            return updatedDatasets;
          } else {
            return [...updatedDatasets, loadedDataset];
          }
        });

        if (loadedDataset.conformsTo) {
          setProfiles(prev => {
            if (prev.some(p => p.id === (loadedDataset.conformsTo as Profile).id)) return prev;
            return [...prev, loadedDataset.conformsTo as Profile];
          });
        }
      }
    } finally {
      setDcatApFeeds(prev => prev.map(f =>
        f.id === datasetFeed.id ? { ...f, loading: false } : f
      ));
    }
  }

  const onToggleDatasetFeed = (id: string) => {
    console.log('toggling', id)
    setDcatApFeeds(dcatApFeeds.map(feed =>
      feed.id === id ? { ...feed, active: !feed.active } : feed
    ));
  }

  const onLoadMoreDatasetFeed = async (id: string) => {
    const feedIndex = dcatApFeeds.findIndex(f => f.id === id);
    if (feedIndex === -1) return;

    const feed = dcatApFeeds[feedIndex];
    if (!feed.hasMore || feed.loading) return;

    // Set loading
    setDcatApFeeds(prev => prev.map(f => f.id === id ? { ...f, loading: true } : f));

    // Fetch next
    await fetchNextLdesPage(feed);

    try {
      for await (const loadedDataset of loadDcatApMembers(feed)) {
        setDatasets(prevDatasets => {
          const updatedDatasets = [...prevDatasets];
          const matchingDatasetIndex = updatedDatasets.findIndex(d => d.id === loadedDataset.id);

          if (matchingDatasetIndex !== -1) {
            const matchingDataset = { ...updatedDatasets[matchingDatasetIndex] };
            if (matchingDataset.distribution) {
              const newDists = loadedDataset.distribution?.filter((d: any) =>
                !matchingDataset.distribution!.some((existing: any) => existing.accessURL === d.accessURL)
              ) || [];
              matchingDataset.distribution = [...matchingDataset.distribution, ...newDists];
            } else {
              matchingDataset.distribution = loadedDataset.distribution;
            }
            updatedDatasets[matchingDatasetIndex] = matchingDataset;
            return updatedDatasets;
          } else {
            return [...updatedDatasets, loadedDataset];
          }
        });

        if (loadedDataset.conformsTo) {
          setProfiles(prev => {
            if (prev.some(p => p.id === (loadedDataset.conformsTo as Profile).id)) return prev;
            return [...prev, loadedDataset.conformsTo as Profile];
          });
        }
      }
    } finally {
      setDcatApFeeds(prev => prev.map(f => f.id === id ? { ...f, loading: false, hasMore: feed.hasMore } : f));
    }
  };

  const onAddFeed = async (url: string) => {
    loadAndSetDcatApFeedAndDatasets(url)
  }

  const sortedDatasets = [
    ...datasets.filter(d => !STATIC_DATASETS.some(s => s.id === d.id)),
    ...datasets.filter(d => STATIC_DATASETS.some(s => s.id === d.id))
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center py-4">
            <a href="https://www.maregraph.eu" className="flex items-center gap-4 no-underline">
              <img src="https://www.maregraph.eu/img/maregraph-logo.svg" alt="MareGraph.eu" className="h-14 w-auto drop-shadow-sm transition-transform hover:scale-105" />
              <div className="flex flex-col">
                <span className="text-2xl font-bold text-gray-900 hover:text-blue-600 transition-colors">MareGraph.eu</span>
                <span className="text-sm text-gray-500 font-medium tracking-wide">Towards an Interoperable Marine Knowledge Graph</span>
              </div>
            </a>
          </div>

          <div>
            <p className="text-gray-600 mt-2">
              Proof of concept application built over the MareGraph building blocks and data resources
            </p>
          </div>

          <nav className="overflow-x-auto mt-4">
            <div className="flex gap-1 -mb-px min-w-max sm:min-w-0">
              <button
                onClick={() => setCurrentPage('data-portal')}
                className={`flex items-center gap-2 px-2 sm:px-4 py-3 border-b-2 transition-colors whitespace-nowrap text-sm sm:text-base ${currentPage === 'data-portal'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                  }`}
              >
                <Database className="w-4 h-4" />
                Catalog Explorer
              </button>
              <button
                onClick={() => setCurrentPage('tree-query')}
                className={`flex items-center gap-2 px-2 sm:px-4 py-3 border-b-2 transition-colors whitespace-nowrap text-sm sm:text-base ${currentPage === 'tree-query'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                  }`}
              >
                <Network className="w-4 h-4" />
                Data Querying over TREE interfaces
              </button>
              <button
                onClick={() => setCurrentPage('data-replication')}
                className={`flex items-center gap-2 px-2 sm:px-4 py-3 border-b-2 transition-colors whitespace-nowrap text-sm sm:text-base ${currentPage === 'data-replication'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                  }`}
              >
                <RefreshCw className="w-4 h-4" />
                Data Replication & Sync
              </button>
            </div>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {currentPage === 'data-portal' ? (
          <DataPortalPage
            datasets={sortedDatasets}
            feeds={dcatApFeeds}
            onToggleDatasetFeed={onToggleDatasetFeed}
            onAddFeed={onAddFeed}
            onLoadMoreDatasetFeed={onLoadMoreDatasetFeed}
          />
        ) : currentPage === 'tree-query' ? (
          <TreeQueryPage datasets={sortedDatasets} />
        ) : currentPage === 'data-replication' ? (
          <DataReplicationPage datasets={sortedDatasets} />
        ) : null}
      </main>
    </div >
  );
}