import { useState } from 'react';
import { Download, Server, RefreshCw, Layers, Database, Settings } from 'lucide-react';
import type { Dataset } from '../util/types';

interface DataReplicationPageProps {
    datasets: Dataset[];
}

export function DataReplicationPage({ datasets }: DataReplicationPageProps) {
    // Extract data services
    const dataServices = datasets.filter(d => {
        const typeStr = Array.isArray(d.type) ? d.type.join(' ') : String(d.type || '');
        const keywordStr = Array.isArray(d.keyword) ? d.keyword.join(' ') : String(d.keyword || '');
        return typeStr.includes('DataService') || keywordStr.includes('LDES') || keywordStr.includes('TREE');
    });

    const [selectedService, setSelectedService] = useState<string>(dataServices.length > 0 ? dataServices[0].id : '');
    const [targetStore, setTargetStore] = useState<string>('oxigraph');
    const [targetUrl, setTargetUrl] = useState<string>('http://target_store:7878/store');
    const [follow, setFollow] = useState<string>('false');
    const [after, setAfter] = useState<string>('');
    const [before, setBefore] = useState<string>('');

    const defaultPorts: Record<string, string> = {
        oxigraph: '7878:7878',
        virtuoso: '8890:8890',
    }

    const defaultImages: Record<string, string> = {
        oxigraph: 'ghcr.io/oxigraph/oxigraph:latest',
        virtuoso: 'openlink/virtuoso-opensource-7:latest'
    }

    const handleDownload = (e: React.FormEvent) => {
        e.preventDefault();
        const service = dataServices.find(d => d.id === selectedService);
        const accessUrl = service?.distribution?.[0]?.accessURL || service?.id || selectedService;

        const composeContent = `version: '3.8'

services:
  ldes2sparql:
    image: ghcr.io/maregraph-eu/ldes2sparql:latest
    container_name: ldes_replicator
    environment:
      - LDES=${accessUrl}
      - SPARQL_ENDPOINT=${targetUrl}
      - FOLLOW=${follow}
      - OPERATION_MODE=${follow === 'true' ? 'Sync' : 'Replication'}
      - MATERIALIZE=true
      - AFTER=${after ? new Date(after).toISOString() : new Date("1000-01-01T00:00:00Z").toISOString()}
      - BEFORE=${before ? new Date(before).toISOString() : new Date("9999-12-31T23:59:59Z").toISOString()}
      - SHAPE=
      - TARGET_GRAPH=
    depends_on:
      - target_store
    networks:
      - ldes

  target_store:
    image: ${defaultImages[targetStore]}
    container_name: local_${targetStore}
    ports:
      - "${defaultPorts[targetStore]}"
    restart: unless-stopped
    networks:
      - ldes

networks:
  ldes:
`;

        const blob = new Blob([composeContent], { type: 'text/yaml' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'docker-compose.yml';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    return (
        <div className="flex flex-col md:flex-row gap-8 min-h-[75vh]">
            {/* Left panel: Info */}
            <div className="w-full md:w-1/3 bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col gap-4">
                <div className="flex items-center gap-3 text-gray-900 border-b border-gray-100 pb-3">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                        <RefreshCw className="w-6 h-6" />
                    </div>
                    <h2 className="font-bold text-xl">Data Replication & Sync</h2>
                </div>

                <p className="text-sm text-gray-600 leading-relaxed mt-2">
                    Use this pipeline to replicate an incoming Linked Data Event Stream (LDES) and continuously synchronize it with a SPARQL-compliant triple store of your choice.
                </p>

                <div className="bg-blue-50/80 rounded-lg p-4 border border-blue-100 mt-2 text-sm text-blue-900 shadow-sm mt-4">
                    <p>
                        <strong>Note:</strong> To run this pipeline locally, you must have <strong>Docker</strong> and <strong>Docker Compose</strong> installed on your system.
                        You can find the installation instructions <a href="https://docs.docker.com/get-docker/" target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-800">here</a>.
                    </p>
                </div>

                <div className="bg-indigo-50/50 rounded-lg p-4 border border-indigo-100 mt-4 text-xs text-indigo-900 space-y-2">
                    <strong>How it works:</strong>
                    <ul className="list-disc leading-relaxed pl-4 text-indigo-800">
                        <li>Select an upstream LDES Data Service.</li>
                        <li>Choose your desired destination SPARQL triple store engine.</li>
                        <li>Download the auto-generated <code>docker-compose.yml</code> file.</li>
                        <li>Run <code>docker-compose up -d</code> to spin up both your graph engine and the synchronization connector.</li>
                    </ul>
                </div>
            </div>

            {/* Right panel: Configuration Form */}
            <div className="w-full md:w-2/3 bg-white rounded-xl shadow-sm border border-gray-200 p-8">
                <form onSubmit={handleDownload} className="flex flex-col gap-6">

                    {/* Data Service Selection */}
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                            <Layers className="w-4 h-4 text-indigo-500" />
                            1. Source Data Service
                        </label>
                        <p className="text-xs text-gray-500 mb-2">Select the LDES stream you want to replicate locally.</p>
                        <select
                            value={selectedService}
                            onChange={(e) => setSelectedService(e.target.value)}
                            className="w-full text-sm rounded-lg border border-gray-300 px-4 py-3 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                            required
                        >
                            <option value="" disabled>Select a Data Service</option>
                            {dataServices.map((service) => (
                                <option key={service.id} value={service.id}>
                                    {service.title || service.id.split('/').pop()}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Target Triple Store Selection */}
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                            <Server className="w-4 h-4 text-indigo-500" />
                            2. Target Triple Store Node
                        </label>
                        <p className="text-xs text-gray-500 mb-2">Select the underlying SPARQL database engine to mount.</p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {[
                                { id: 'oxigraph', name: 'Oxigraph' },
                                { id: 'virtuoso', name: 'Virtuoso' },
                            ].map((engine) => (
                                <label
                                    key={engine.id}
                                    className={`flex items-center justify-center py-3 border rounded-lg cursor-pointer transition-all ${targetStore === engine.id ? 'bg-indigo-50 border-indigo-500 text-indigo-700 font-bold shadow-sm' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}
                                >
                                    <input
                                        type="radio"
                                        name="tripleStore"
                                        value={engine.id}
                                        checked={targetStore === engine.id}
                                        onChange={(e) => {
                                            setTargetStore(e.target.value);
                                            if (e.target.value === 'oxigraph') setTargetUrl(follow === 'true' ? 'http://target_store:7878/update' : 'http://target_store:7878/store');
                                            if (e.target.value === 'virtuoso') setTargetUrl(follow === 'true' ? 'http://target_store:8890/sparql' : 'http://target_store:8890/sparql-graph-crud/');
                                        }}
                                        className="hidden"
                                    />
                                    {engine.name}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Target URL Configuration */}
                    <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                            <Database className="w-4 h-4 text-indigo-500" />
                            3. Internal SPARQL Endpoint Route
                        </label>
                        <p className="text-xs text-gray-500 mb-2">The docker networking path mapping the sync daemon to the datastore.</p>
                        <input
                            type="text"
                            value={targetUrl}
                            onChange={(e) => setTargetUrl(e.target.value)}
                            className="w-full font-mono text-sm rounded-lg border border-gray-300 px-4 py-3 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors"
                            placeholder="http://target_store:PORT/query"
                            required
                        />
                    </div>

                    {/* Synchronisation Configuration */}
                    <div className="space-y-4">
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-800">
                            <Settings className="w-4 h-4 text-indigo-500" />
                            4. Replication Settings
                        </label>

                        {/* Follow (Sync) Toggle */}
                        <div className="flex items-center justify-between bg-gray-50 border border-gray-200 rounded-lg p-4">
                            <div>
                                <h4 className="text-sm font-semibold text-gray-900 mb-1">Continuous Synchronization (Follow)</h4>
                                <p className="text-xs text-gray-500">Keep running and wait for new data updates.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input type="checkbox" className="sr-only" checked={follow === 'true'} onChange={(e) => {
                                    const isFollow = e.target.checked;
                                    setFollow(isFollow ? 'true' : 'false');
                                    if (targetStore === 'oxigraph') {
                                        setTargetUrl(isFollow ? 'http://target_store:7878/update' : 'http://target_store:7878/store');
                                    } else if (targetStore === 'virtuoso') {
                                        setTargetUrl(isFollow ? 'http://target_store:8890/sparql' : 'http://target_store:8890/sparql-graph-crud/');
                                    }
                                }} />
                                <div className={`w-11 h-6 rounded-full transition-colors flex items-center px-0.5 focus-within:ring-4 focus-within:ring-indigo-300 ${follow === 'true' ? 'bg-indigo-600' : 'bg-gray-200'}`}>
                                    <div className={`bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform ${follow === 'true' ? 'translate-x-5' : 'translate-x-0'}`} />
                                </div>
                            </label>
                        </div>

                        {/* After and Before dates */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700">Filter After Date (Optional)</label>
                                <input type="date" value={after} onChange={(e) => setAfter(e.target.value)} className="w-full text-sm rounded-lg border border-gray-300 px-3 py-2 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors" />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-semibold text-gray-700">Filter Before Date (Optional)</label>
                                <input type="date" value={before} onChange={(e) => setBefore(e.target.value)} className="w-full text-sm rounded-lg border border-gray-300 px-3 py-2 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 transition-colors" />
                            </div>
                        </div>
                    </div>

                    <hr className="my-2 border-gray-100" />

                    {/* Submit Action */}
                    <button
                        type="submit"
                        className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white rounded-xl py-3.5 font-bold hover:bg-indigo-700 transition-colors shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                        disabled={!selectedService || !targetStore || !targetUrl}
                    >
                        <Download className="w-5 h-5" />
                        Download Docker Compose
                    </button>

                </form>
            </div >
        </div >
    );
}
