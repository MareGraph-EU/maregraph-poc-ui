import { useState } from 'react';
import { Database, Calendar, Tag, Building, Search, CheckSquare, Square, Shapes as ShapesIcon, Shapes } from 'lucide-react';
import { Feed, Pipeline, Dataset, Profile } from '../util/types';
import { Virtuoso } from "react-virtuoso";

interface DatasetBrowserProps {
  feeds: Feed[];
  datasets: Dataset[];
  selectedDatasets: Set<string>;
  targetProfile?: string | null;
  onToggleDataset: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onDeselectAll: () => void;
}

export function DatasetBrowser({
  feeds,
  datasets,
  selectedDatasets,
  targetProfile,
  onToggleDataset,
  onSelectAll,
  onDeselectAll,
}: DatasetBrowserProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [typeInput, setTypeInput] = useState('');
  const [showTypeDropdown, setShowTypeDropdown] = useState(false);

  const activeFeeds = feeds.filter(feed => feed.active);
  const activeFeedIds = activeFeeds.map(feed => feed.id);
  const activeFeedUrls = activeFeeds.map(feed => feed.url);

  const filteredDatasets = datasets.filter(dataset => {
    const hasActiveFeed = activeFeedIds.includes(dataset.feedId as string) || activeFeedUrls.includes(dataset.feedId as string);

    const matchesSearch = searchTerm === '' ||
      dataset.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dataset.description?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      dataset.publisher?.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesTypes = selectedTypes.length === 0 ||
      selectedTypes.some(t => {
        const isDataService = (Array.isArray(dataset.type) ? dataset.type : [dataset.type]).includes("http://www.w3.org/ns/dcat#DataService");
        return (t === "Data Service" && isDataService) || (t === "Dataset" && !isDataService);
      });

    return hasActiveFeed && matchesSearch && matchesTypes;
  });

  const allTypes = ["Dataset", "Data Service"];

  // Filter dropdown options based on input and exclude already selected
  const filteredTypeOptions = allTypes.filter(t =>
    t.toLowerCase().includes(typeInput.toLowerCase()) &&
    !selectedTypes.includes(t)
  );

  const handleAddType = (typeValue: string) => {
    if (typeValue && !selectedTypes.includes(typeValue)) {
      setSelectedTypes([...selectedTypes, typeValue]);
      setTypeInput('');
      setShowTypeDropdown(false);
    }
  };

  const handleRemoveType = (typeValue: string) => {
    setSelectedTypes(selectedTypes.filter(t => t !== typeValue));
  };

  const handleSelectAll = () => {
    const allFilteredIds = filteredDatasets.map(d => d.id);
    onSelectAll(allFilteredIds);
  };

  const allFilteredSelected = filteredDatasets.length > 0 &&
    filteredDatasets.every(d => selectedDatasets.has(d.id));

  // Helper function to determine dataset alignment status
  const getAlignmentStatus = (dataset: Dataset): 'direct' | 'pipeline' | 'none' => {
    if (!targetProfile) return 'none';

    // Check if dataset is already using the target shape (direct match)
    if (dataset.shapeId === targetProfile) {
      return 'direct';
    }

    return 'none';
  };

  // Helper function to get the background color based on alignment and selection
  const getCardClassName = (dataset: Dataset): string => {
    const alignmentStatus = getAlignmentStatus(dataset);
    const isSelected = selectedDatasets.has(dataset.id);

    if (isSelected) {
      return 'border-blue-400 bg-blue-50 shadow-md';
    }

    switch (alignmentStatus) {
      case 'direct':
        return 'border-green-300 bg-green-50 hover:border-green-400 hover:shadow-md';
      case 'pipeline':
        return 'border-green-200 bg-green-50/50 hover:border-green-300 hover:shadow-md';
      default:
        return 'border-gray-200 hover:border-blue-300 hover:shadow-md';
    }
  };

  console.log("TEST", datasets, datasets.map(d => d.distribution))

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center gap-2 mb-4">
          <Database className="w-5 h-5 text-blue-600" />
          <h2 className="text-gray-900">Available Data Resources</h2>
          <span className="ml-auto text-gray-600">
            {filteredDatasets.length} {filteredDatasets.length === 1 ? 'data resource' : 'data resources'}
            {selectedDatasets.size > 0 && (
              <span className="ml-2">
                ({selectedDatasets.size} selected)
              </span>
            )}
          </span>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Search datasets..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {filteredDatasets.length > 0 && (
          <div className="mb-4">
            <button
              onClick={allFilteredSelected ? onDeselectAll : handleSelectAll}
              className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200 transition-colors"
            >
              {allFilteredSelected ? (
                <>
                  <CheckSquare className="w-4 h-4" />
                  Deselect All
                </>
              ) : (
                <>
                  <Square className="w-4 h-4" />
                  Select All Filtered
                </>
              )}
            </button>
          </div>
        )}

        {targetProfile && (
          <div className="mb-4 p-3 bg-gray-50 border border-gray-200 rounded-lg">
            <p className="text-sm text-gray-700 mb-2">Alignment Status for {targetProfile}:</p>
            <div className="space-y-1 text-sm">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-green-50 border-2 border-green-300 rounded"></div>
                <span className="text-gray-600">Direct match (already using target profile)</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 bg-green-50/50 border-2 border-green-200 rounded"></div>
                <span className="text-gray-600">Can be aligned via pipeline</span>
              </div>
            </div>
          </div>
        )}

        {allTypes.length > 0 && (
          <div className="mt-4">
            <p className="text-gray-700 mb-2">Filter by type:</p>
            <div className="relative">
              <input
                type="text"
                placeholder="Add type filter (Dataset, Data Service)..."
                value={typeInput}
                onChange={(e) => setTypeInput(e.target.value)}
                onFocus={() => setShowTypeDropdown(true)}
                onBlur={() => setTimeout(() => setShowTypeDropdown(false), 200)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {showTypeDropdown && filteredTypeOptions.length > 0 && (
                <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-48 overflow-y-auto">
                  {filteredTypeOptions.map(t => (
                    <button
                      key={t}
                      onClick={() => handleAddType(t)}
                      className="w-full text-left px-3 py-2 hover:bg-blue-50 transition-colors"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {selectedTypes.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {selectedTypes.map(t => (
                  <button
                    key={t}
                    onClick={() => handleRemoveType(t)}
                    className="inline-flex items-center gap-1 px-3 py-1 bg-blue-600 text-white rounded-full text-sm hover:bg-blue-700 transition-colors"
                  >
                    {t}
                    <span className="ml-1">×</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="max-h-[calc(100vh-20rem)] overflow-y-auto">
        {filteredDatasets.length === 0 ? (
          <div className="p-12 text-center">
            <Database className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500">
              {feeds.length === 0
                ? 'No active feeds. Add feeds to see datasets.'
                : 'No datasets found matching your criteria.'}
            </p>
          </div>
        ) : (

          <div className="p-6 space-y-4">
            <DatasetListVirtualized
              filteredDatasets={filteredDatasets}
              selectedDatasets={selectedDatasets}
              feeds={feeds}
              onToggleDataset={onToggleDataset}
              getCardClassName={getCardClassName}
            />
          </div>
        )}
      </div>
    </div>
  );
}

interface DatasetListVirtualizedProps {
  filteredDatasets: Dataset[];
  selectedDatasets: Set<string>;
  feeds: Feed[];
  onToggleDataset: (id: string) => void;
  getCardClassName: (dataset: Dataset) => string;
  [key: string]: any;
}

export function DatasetListVirtualized({
  filteredDatasets,
  selectedDatasets,
  onToggleDataset,
  getCardClassName,
  feeds,
  ...props
}: DatasetListVirtualizedProps) {

  return (
    <Virtuoso
      style={{ height: "80vh" }}
      data={filteredDatasets}
      itemContent={(_, dataset) => (
        <div className="p-6">
          <article
            className={`p-5 border rounded-lg transition-all ${getCardClassName(dataset)}`}
          >
            <div className="flex items-start gap-4 mb-3">
              <button
                onClick={() => onToggleDataset(dataset.id)}
                className="flex-shrink-0 mt-1 text-gray-600 hover:text-blue-600 transition-colors"
                title={selectedDatasets.has(dataset.id) ? 'Deselect' : 'Select'}
              >
                {selectedDatasets.has(dataset.id) ? (
                  <CheckSquare className="w-5 h-5 text-blue-600" />
                ) : (
                  <Square className="w-5 h-5" />
                )}
              </button>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-gray-900 font-medium">
                    {dataset.title}
                  </h3>
                  {(Array.isArray(dataset.type) ? dataset.type : [dataset.type]).includes("http://www.w3.org/ns/dcat#DataService") ? (
                    <span className="px-2 py-0.5 bg-indigo-100 text-indigo-700 rounded text-xs font-semibold border border-indigo-200">Data Service</span>
                  ) : (
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-semibold border border-blue-200">Dataset</span>
                  )}
                </div>
              </div>
            </div>

            <p className="text-gray-600 mb-3 ml-9">
              {dataset.description}
            </p>

            {(dataset.publisher || dataset.issued) && (
              <div className="flex flex-wrap gap-4 text-sm text-gray-600 mb-3 ml-9">
                {dataset.publisher && (
                  <div className="flex items-center gap-1.5">
                    <Building className="w-4 h-4" />
                    <span>{dataset.publisher}</span>
                  </div>
                )}
                {dataset.issued && (
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-4 h-4" />
                    <span>Published: {typeof (dataset.issued as Date).getMonth === 'function' ? (dataset.issued as Date).toDateString() : dataset.issued as string}</span>
                  </div>
                )}
              </div>
            )}

            {dataset.keyword && (!Array.isArray(dataset.keyword) || dataset.keyword.length > 0) && (
              <div className="flex items-start gap-2 mb-3 ml-9">
                <Tag className="w-4 h-4 mt-1" />
                <div className="flex flex-wrap gap-2">
                  {(Array.isArray(dataset.keyword) ? dataset.keyword : [dataset.keyword]).map((keyword: any) => (
                    <span
                      key={keyword}
                      className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-sm"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="ml-9 mb-3">
              <p className="text-sm text-gray-600 mb-2">
                {(Array.isArray(dataset.type) ? dataset.type : [dataset.type]).includes("http://www.w3.org/ns/dcat#DataService") ? "Endpoint URL" : "Distributions"}
              </p>
              <div className="flex flex-wrap gap-2">
                {(Array.isArray(dataset.type) ? dataset.type : [dataset.type]).includes("http://www.w3.org/ns/dcat#DataService")
                  ? Array.from(new Set(
                    ((Array.isArray(dataset.endpointURL) ? dataset.endpointURL : (dataset.endpointURL ? [dataset.endpointURL] : [])) as any[])
                      .concat((Array.isArray(dataset.endpointDescription) ? dataset.endpointDescription : (dataset.endpointDescription ? [dataset.endpointDescription] : [])) as any[])
                      .concat((Array.isArray(dataset.distribution) ? dataset.distribution : (dataset.distribution ? [dataset.distribution] : []))
                        .map((d: any) => d.accessURL || d))
                      .filter(Boolean)
                      .map((url: any) => typeof url === 'string' ? url : url.id || url)
                  )).map((href: string, idx: number) => {
                    return (
                      <div key={`endpoint-${idx}`} className="flex flex-wrap gap-2">
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 p-1.5 text-blue-600 hover:bg-blue-100 rounded transition-colors text-wrap"
                          title="View endpoint"
                        >
                          <label className='text-wrap cursor-pointer'>{href}</label>
                        </a>
                      </div>
                    );
                  })
                  : (Array.isArray(dataset.distribution) ? dataset.distribution : (dataset.distribution ? [dataset.distribution] : []))
                    .map((distribution: any, idx: number) => (
                      <div key={`dist-${idx}`} className="flex flex-wrap gap-2">
                        <a
                          href={distribution.accessURL || (typeof distribution === 'string' ? distribution : distribution.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-shrink-0 p-1.5 text-blue-600 hover:bg-blue-100 rounded transition-colors text-wrap"
                          title="View dataset"
                        >
                          <label className='text-wrap cursor-pointer'>{distribution.accessURL || (typeof distribution === 'string' ? distribution : distribution.id)}</label>
                        </a>
                      </div>
                    ))
                }
              </div>
            </div>

            <div className="mt-3 pt-3 border-t border-gray-100 ml-9">
              <span className="text-sm text-gray-500">
                Source: {feeds.filter(feed => feed.id === dataset.feedId)[0]?.name}
              </span>
            </div>
          </article>
        </div>
      )}
    />
  );
}
