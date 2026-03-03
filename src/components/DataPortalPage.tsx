import { useState } from 'react';
import { CatalogManager } from './CatalogManager';
import { DatasetBrowser } from './DatasetBrowser';
import { Feed, Dataset } from '../util/types';

interface DataPortalPageProps {
  feeds: Feed[];
  datasets: Dataset[];

  onToggleDatasetFeed: (id: string) => void;
  onAddFeed: (url: string) => Promise<void>
  onLoadMoreDatasetFeed: (id: string) => void;
}

export function DataPortalPage({
  datasets,
  feeds,
  onToggleDatasetFeed,
  onAddFeed,
  onLoadMoreDatasetFeed
}: DataPortalPageProps) {

  const [selectedDatasets, setSelectedDatasets] = useState<Set<string>>(new Set());

  const handleToggleDataset = (id: string) => {
    const newSelected = new Set(selectedDatasets);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedDatasets(newSelected);
  };

  const handleSelectAll = (ids: string[]) => {
    setSelectedDatasets(new Set([...selectedDatasets, ...ids]));
  };

  const handleDeselectAll = () => {
    setSelectedDatasets(new Set());
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="space-y-6">
        <CatalogManager
          feeds={feeds}
          onAddFeed={onAddFeed}
          onToggleFeed={onToggleDatasetFeed}
          onRemoveFeed={() => { }}
          onLoadMore={onLoadMoreDatasetFeed}
          canAddFeed={true}
        />
      </div>

      <div className="lg:col-span-2">
        <DatasetBrowser
          feeds={feeds.filter(f => f.active)}  // todo: reset this to feeds
          datasets={datasets}
          selectedDatasets={selectedDatasets}
          onToggleDataset={handleToggleDataset}
          onSelectAll={handleSelectAll}
          onDeselectAll={handleDeselectAll}
        />
      </div>
    </div>
  );
}
