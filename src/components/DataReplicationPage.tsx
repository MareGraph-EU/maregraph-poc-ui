import { useState } from 'react';
import { Download, Server, RefreshCw, Layers, Database } from 'lucide-react';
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
    const [targetUrl, setTargetUrl] = useState<string>('http://localhost:7878/query');

    const defaultPorts: Record<string, string> = {
        oxigraph: '7878:7878',
        virtuoso: '8890:8890',
        graphdb: '7200:7200'
    }

    const defaultImages: Record<string, string> = {
        oxigraph: 'oxigraph/oxigraph:latest',
        virtuoso: 'openlink/virtuoso-opensource-7:latest',
        graphdb: 'ontotext/graphdb:10.8.0'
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
      - TARGET_TRIPLE_STORE=${targetStore.toUpperCase()}
    depends_on:
      - target_store
    restart: unless-stopped

  target_store:
    image: ${defaultImages[targetStore]}
    container_name: local_${targetStore}
    ports:
      - "${defaultPorts[targetStore]}"
    restart: unless-stopped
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

                <div className="bg-indigo-50/50 rounded-lg p-4 border border-indigo-100 mt-4 text-xs text-indigo-900 space-y-2">
                    <strong>How it works:</strong>
                    <ul className="list-disc leading-relaxed pl-4 text-indigo-800">
                        <li>Select an upstream DataService interface catalogued within the web platform.</li>
                        <li>Choose your desired destination SPARQL triple store engine.</li>
                        <li>Define where it will be mounted locally or on your remote private cloud.</li>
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
                                { id: 'graphdb', name: 'GraphDB' },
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
                                            if (e.target.value === 'oxigraph') setTargetUrl('http://target_store:7878/query');
                                            if (e.target.value === 'virtuoso') setTargetUrl('http://target_store:8890/sparql');
                                            if (e.target.value === 'graphdb') setTargetUrl('http://target_store:7200/repositories/ldes');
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
