import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Network, Database, Map as MapIcon, Calendar, MapPin, Search, Layers, LoaderCircle, Plus, Eye, EyeOff, Trash2, ChevronDown, ChevronRight, X } from 'lucide-react';
import { MapContainer, TileLayer, Marker, useMapEvents, Rectangle, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { replicateLDES, parse_condition, empty_condition } from 'ldes-client';
import { Store, Quad, DataFactory } from 'n3';
import { rdfDereferencer } from 'rdf-dereference';
import type { Dataset } from '../util/types';

// @ts-ignore
import icon from 'leaflet/dist/images/marker-icon.png';
// @ts-ignore
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

export interface DataEntity {
    id: string;
    type: string;
    sourceUrl: string;
    latLng?: [number, number];
    properties: Record<string, { shortName: string; values: string[]; termTypes?: string[] }>;
    allQuads?: Quad[];
}

const formatCamelCase = (text: string) => {
    return text.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
};

const isUri = (str: string) => {
    try {
        new URL(str);
        return str.startsWith('http://') || str.startsWith('https://') || str.startsWith('urn:');
    } catch {
        return false;
    }
};

const RenderValue = ({ value, termType, uri, onAphiaClick, onBlankNodeClick }: { value: string, termType?: string, uri?: string, onAphiaClick?: (url: string) => void, onBlankNodeClick?: () => void }) => {
    if (termType === 'BlankNode') {
        return (
            <button
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (onBlankNodeClick) onBlankNodeClick();
                }}
                className="text-indigo-600 hover:text-indigo-800 hover:underline focus:outline-none flex items-center gap-1.5"
            >
                <Layers className="w-3 h-3" />
                [Nested Node]
            </button>
        );
    }
    const lowerUri = uri?.toLowerCase();
    if (lowerUri === "http://rs.tdwg.org/dwc/terms/aphiaid" || lowerUri === "http://rs.tdwg.org/dwc/terms/aphiaidaccepted") {
        const urlToFetch = `https://aphia.org/id/taxname/${value}`;
        return (
            <a
                href={urlToFetch}
                onClick={(e) => {
                    if (onAphiaClick) {
                        e.preventDefault();
                        e.stopPropagation();
                        onAphiaClick(urlToFetch);
                    }
                }}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 hover:text-blue-800 hover:underline focus:outline-none flex items-center gap-1.5 w-fit"
            >
                <Layers className="w-3 h-3" />
                {value}
            </a>
        );
    }
    if (isUri(value)) {
        return <a href={value} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 hover:underline focus:outline-none">{value}</a>;
    }
    return <>{value}</>;
};

function EntityCard({ entity, isHighlighted, onClick, onAphiaClick }: { entity: DataEntity, isHighlighted?: boolean, onClick?: () => void, onAphiaClick?: (url: string) => void }) {
    const [isOpen, setIsOpen] = useState(false);
    const [blankNodeId, setBlankNodeId] = useState<{ id: string, quads: Quad[] } | null>(null);

    // Determine semantic title based on requested predicate fallback hierarchy
    let displayTitle = entity.id.split(/#|\//).pop() || entity.id;
    const titlePredicates = [
        "http://www.w3.org/2004/02/skos/core#prefLabel",
        "http://rs.tdwg.org/dwc/terms/scientificName",
        "https://aphia.org/ns/taxon-name/scientificName",
        "http://www.w3.org/2000/01/rdf-schema#label",
        "http://purl.org/dc/terms/title"
    ];

    for (const pred of titlePredicates) {
        if (entity.properties[pred] && entity.properties[pred].values.length > 0) {
            displayTitle = entity.properties[pred].values[0];
            break;
        }
    }

    return (
        <div
            id={`entity-${entity.id.replace(/[^a-zA-Z0-9]/g, '-')}`}
            className={`bg-white border rounded-lg shadow-sm transition-all overflow-hidden ${isHighlighted ? 'border-blue-500 shadow-md ring-1 ring-blue-500 bg-blue-50/10' : 'border-gray-200 hover:shadow-md'}`}
        >
            <div
                className={`flex items-center justify-between p-4 cursor-pointer transition-colors ${isHighlighted ? 'hover:bg-blue-50/50' : 'hover:bg-gray-50'}`}
                onClick={() => {
                    setIsOpen(!isOpen);
                    if (onClick) onClick();
                }}
            >
                <div className="flex items-center gap-2 overflow-hidden flex-grow mr-2">
                    {isOpen ? <ChevronDown className="w-4 h-4 text-gray-400 flex-shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />}
                    <h3 className="font-bold text-gray-900 text-sm truncate" title={displayTitle}>
                        {displayTitle}
                    </h3>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-600 px-2 py-0.5 rounded flex-shrink-0">
                    {formatCamelCase(entity.type)}
                </span>
            </div>
            {isOpen && (
                <div className="p-4 pt-0 space-y-1.5 border-t border-gray-50 text-xs bg-gray-50/30">
                    <div className="flex flex-col mb-1 pb-1 border-b border-gray-50 mt-2">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">ID</span>
                        <span className="text-gray-700 font-mono break-all" title={entity.id}>
                            <RenderValue value={entity.id} />
                        </span>
                    </div>
                    {Object.entries(entity.properties).map(([uri, prop]) => (
                        <div key={`prop-${uri}`} className="flex flex-col mb-1 pb-1 border-b border-gray-50 last:border-0 last:pb-0">
                            <a href={uri} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-blue-500 hover:text-blue-700 uppercase tracking-wider hover:underline w-fit" title={uri}>
                                {formatCamelCase(prop.shortName)}
                            </a>
                            {prop.values.map((v, i) => (
                                <span key={`val-${i}`} className="text-gray-700 font-mono break-all">
                                    <RenderValue
                                        value={v}
                                        termType={prop.termTypes?.[i]}
                                        uri={uri}
                                        onAphiaClick={onAphiaClick}
                                        onBlankNodeClick={() => entity.allQuads && setBlankNodeId({ id: v, quads: entity.allQuads })}
                                    />
                                </span>
                            ))}
                        </div>
                    ))}
                </div>
            )}
            {blankNodeId && (
                <BlankNodeModal bnodeId={blankNodeId.id} allQuads={blankNodeId.quads} onClose={() => setBlankNodeId(null)} onAphiaClick={onAphiaClick} />
            )}
        </div>
    );
}

function MapBoxDrawer({
    isActive,
    onBoundsSelected,
}: {
    isActive: boolean;
    onBoundsSelected: (bounds: L.LatLngBounds) => void;
}) {
    const [start, setStart] = useState<L.LatLng | null>(null);
    const [current, setCurrent] = useState<L.LatLng | null>(null);
    const map = useMap();

    useEffect(() => {
        if (isActive) {
            map.dragging.disable();
            map.getContainer().style.cursor = 'crosshair';
        } else {
            map.dragging.enable();
            map.getContainer().style.cursor = '';
            setStart(null);
            setCurrent(null);
        }
    }, [isActive, map]);

    useMapEvents({
        mousedown(e) {
            if (isActive) {
                setStart(e.latlng);
                setCurrent(e.latlng);
            }
        },
        mousemove(e) {
            if (isActive && start) {
                setCurrent(e.latlng);
            }
        },
        mouseup(e) {
            if (isActive && start) {
                setCurrent(e.latlng);
                const finalBounds = L.latLngBounds(start, e.latlng);
                if (start.lat !== e.latlng.lat && start.lng !== e.latlng.lng) {
                    onBoundsSelected(finalBounds);
                }
                setStart(null);
                setCurrent(null);
            }
        },
    });

    if (start && current && start.lat !== current.lat && start.lng !== current.lng) {
        return <Rectangle bounds={L.latLngBounds(start, current)} pathOptions={{ color: '#2563eb', weight: 2, fillOpacity: 0.2 }} />;
    }
    return null;
}

function MapFlyToActive({ activeEntityId, entities }: { activeEntityId: string | null, entities: DataEntity[] }) {
    const map = useMap();
    useEffect(() => {
        if (activeEntityId) {
            const activeEntity = entities.find(e => e.id === activeEntityId);
            if (activeEntity && activeEntity.latLng) {
                map.flyTo(activeEntity.latLng, 12, { duration: 1.5 });
            }
        }
    }, [activeEntityId, entities, map]);
    return null;
}

function AphiaModal({ url, onClose }: { url: string, onClose: () => void }) {
    const [isLoading, setIsLoading] = useState(true);
    const [triples, setTriples] = useState<{ p: string, o: string, pFull: string }[]>([]);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let mounted = true;
        const fetchAphia = async () => {
            try {
                setIsLoading(true);
                const resp = await rdfDereferencer.dereference(url, { headers: { 'Accept': 'text/turtle, application/n-triples, application/ld+json' } });
                const store = new Store();

                await new Promise((resolve, reject) => {
                    store.import(resp.data)
                        .on('end', resolve)
                        .on('error', reject);
                });

                if (!mounted) return;

                // Fetch triples where the URL specifically matches as the Subject
                const subjectNode = DataFactory.namedNode(url);
                const exactSubjectQuads = store.getQuads(subjectNode, null, null, null);

                // Fallback to all retrieved logic if specifically the URL was redirected or not the strict node
                const targetQuads = exactSubjectQuads.length > 0 ? exactSubjectQuads : store.getQuads(null, null, null, null);

                setTriples(targetQuads.map(q => ({
                    pFull: q.predicate.value,
                    p: q.predicate.value.split(/#|\//).pop() || q.predicate.value,
                    o: q.object.value
                })));
            } catch (e: any) {
                if (mounted) setError(e.message || 'Failed to fetch taxonomic RDF triples');
            } finally {
                if (mounted) setIsLoading(false);
            }
        };
        fetchAphia();
        return () => { mounted = false; };
    }, [url]);

    return createPortal(
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm z-[2000] p-4 flex justify-center items-center">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col font-mono text-sm overflow-hidden relative" style={{ maxHeight: '85vh' }}>
                <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 flex-shrink-0">
                    <div className="font-bold text-gray-800 flex items-center gap-2 min-w-0 flex-1 pr-4">
                        <Database className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                        <span className="truncate">Taxon: {url}</span>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded transition-colors flex-shrink-0">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="overflow-y-auto p-4 flex-1" style={{ minHeight: 0 }}>
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-16 text-gray-400">
                            <LoaderCircle className="w-10 h-10 animate-spin mb-4 text-indigo-500" />
                            <p>Querying Aphia.org RDF endpoint...</p>
                        </div>
                    ) : error ? (
                        <div className="text-red-500 p-4 bg-red-50/50 rounded-lg whitespace-pre-wrap">{error}</div>
                    ) : triples.length === 0 ? (
                        <div className="text-gray-500 p-4 text-center">No RDF triples found.</div>
                    ) : (
                        <div className="space-y-3">
                            {triples.map((t, i) => (
                                <div key={i} className="flex flex-col mb-2 pb-2 border-b border-gray-50 last:border-0 hover:bg-gray-50/50 rounded p-1 transition-colors">
                                    <a href={t.pFull} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider truncate mb-1 hover:underline w-fit" title={t.pFull}>
                                        {formatCamelCase(t.p)}
                                    </a>
                                    <span className="text-gray-700 break-all pl-1 border-l-2 border-gray-200">
                                        <RenderValue value={t.o} termType={t.o.startsWith('_:') ? 'BlankNode' : 'Literal'} uri={t.pFull} />
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}

function BlankNodeModal({ bnodeId, allQuads, onClose, onAphiaClick }: { bnodeId: string, allQuads: Quad[], onClose: () => void, onAphiaClick?: (url: string) => void }) {
    const [nestedBnode, setNestedBnode] = useState<{ id: string, quads: Quad[] } | null>(null);
    const properties: Record<string, { shortName: string; values: string[]; termTypes: string[] }> = {};

    for (const quad of allQuads) {
        if (quad.subject.value === bnodeId && quad.predicate.value !== "http://www.w3.org/1999/02/22-rdf-syntax-ns#type") {
            const uri = quad.predicate.value;
            if (!properties[uri]) {
                properties[uri] = {
                    shortName: uri.split(/#|\//).pop() || uri,
                    values: [],
                    termTypes: []
                };
            }
            properties[uri].values.push(quad.object.value);
            properties[uri].termTypes.push(quad.object.termType);
        }
    }

    return createPortal(
        <div className="fixed inset-0 bg-gray-900/60 backdrop-blur-sm z-[2000] p-4 flex justify-center items-center">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl flex flex-col font-mono text-sm overflow-hidden relative" style={{ maxHeight: '85vh' }}>
                <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 flex-shrink-0">
                    <div className="font-bold text-gray-800 flex items-center gap-2 min-w-0 flex-1 pr-4">
                        <Layers className="w-4 h-4 text-indigo-500 flex-shrink-0" />
                        <span className="truncate">Complex Node details</span>
                    </div>
                    <button onClick={onClose} className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-200 rounded transition-colors flex-shrink-0">
                        <X className="w-5 h-5" />
                    </button>
                </div>
                <div className="overflow-y-auto p-4 flex-1" style={{ minHeight: 0 }}>
                    <div className="space-y-3">
                        {Object.keys(properties).length === 0 ? (
                            <div className="text-gray-500 p-4 text-center">No nested properties discovered.</div>
                        ) : (
                            Object.entries(properties).map(([uri, prop]) => (
                                <div key={uri} className="flex flex-col mb-2 pb-2 border-b border-gray-50 last:border-0 hover:bg-gray-50/50 rounded p-1 transition-colors">
                                    <a href={uri} target="_blank" rel="noopener noreferrer" className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider truncate mb-1 hover:underline w-fit" title={uri}>
                                        {formatCamelCase(prop.shortName)}
                                    </a>
                                    {prop.values.map((v, i) => (
                                        <span key={i} className="text-gray-700 break-all pl-1 border-l-2 border-gray-200">
                                            <RenderValue
                                                value={v}
                                                termType={prop.termTypes[i]}
                                                uri={uri}
                                                onAphiaClick={onAphiaClick}
                                                onBlankNodeClick={() => setNestedBnode({ id: v, quads: allQuads })}
                                            />
                                        </span>
                                    ))}
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
            {nestedBnode && (
                <BlankNodeModal
                    bnodeId={nestedBnode.id}
                    allQuads={nestedBnode.quads}
                    onClose={() => setNestedBnode(null)}
                    onAphiaClick={onAphiaClick}
                />
            )}
        </div>,
        document.body
    );
}

export function TreeQueryPage({ datasets = [] }: { datasets?: Dataset[] }) {
    const dataServices = datasets.filter(d => {
        const typeStr = Array.isArray(d.type) ? d.type.join(' ') : String(d.type || '');
        const keywordStr = Array.isArray(d.keyword) ? d.keyword.join(' ') : String(d.keyword || '');
        return typeStr.includes('DataService') || keywordStr.includes('LDES') || keywordStr.includes('TREE');
    });

    const [treeUrls, setTreeUrls] = useState<{ id: string, url: string, active: boolean }[]>([]);
    const [showForm, setShowForm] = useState(false);
    const [newUrl, setNewUrl] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [bboxStr, setBboxStr] = useState('');
    const [isDrawing, setIsDrawing] = useState(false);
    const [drawnBounds, setDrawnBounds] = useState<L.LatLngBounds | null>(null);
    const [entities, setEntities] = useState<DataEntity[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeEntityId, setActiveEntityId] = useState<string | null>(null);
    const [aphiaModalUrl, setAphiaModalUrl] = useState<string | null>(null);

    const handleEntityClick = (entityId: string) => {
        setActiveEntityId(entityId);
        const el = document.getElementById(`entity-${entityId.replace(/[^a-zA-Z0-9]/g, '-')}`);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    };

    const handleApplySelection = async () => {
        setIsLoading(true);
        const results: DataEntity[] = [];
        const activeUrls = treeUrls.filter(u => u.active).map(u => u.url);

        if (activeUrls.length === 0) {
            setEntities([]);
            setIsLoading(false);
            return;
        }

        let conditionOpt = empty_condition();
        if (drawnBounds) {
            const s = drawnBounds.getSouth();
            const n = drawnBounds.getNorth();
            const w = drawnBounds.getWest();
            const e = drawnBounds.getEast();

            const rdfText = `
@prefix csp: <http://vocab.deri.ie/csp#>.
@prefix tree: <https://w3id.org/tree#>.
@prefix dwc: <http://rs.tdwg.org/dwc/terms/>.
@prefix xsd: <http://www.w3.org/2001/XMLSchema#>.

<> a csp:And;
  csp:and [
    a csp:Condition;
    tree:relationType tree:GreaterThanOrEqualToRelation;
    tree:path dwc:latitude;
    tree:value "${s}"^^xsd:float;
    tree:compareType "float";
  ];
  csp:and [
    a csp:Condition;
    tree:relationType tree:LessThanRelation;
    tree:path dwc:latitude;
    tree:value "${n}"^^xsd:float;
    tree:compareType "float";
  ];
  csp:and [
    a csp:Condition;
    tree:relationType tree:GreaterThanOrEqualToRelation;
    tree:path dwc:longitude;
    tree:value "${w}"^^xsd:float;
    tree:compareType "float";
  ];
  csp:and [
    a csp:Condition;
    tree:relationType tree:LessThanRelation;
    tree:path dwc:longitude;
    tree:value "${e}"^^xsd:float;
    tree:compareType "float";
  ].
`;
            try {
                conditionOpt = parse_condition(rdfText, "http://example.org/");
            } catch (err) {
                console.error("Failed to parse condition:", err);
            }
        }

        try {
            const fetchPromises = activeUrls.map(async (url) => {
                const ldesClient = replicateLDES({
                    url,
                    before: toDate ? new Date(toDate) : undefined,
                    after: fromDate ? new Date(fromDate) : undefined,
                    condition: conditionOpt,
                    shapeFile: url.includes("eurobis.org/feed")
                        ? "https://semiceu.github.io/LDES-DCAT-AP-feeds/shape.ttl#ActivityShape"
                        : undefined
                });

                const reader = ldesClient.stream().getReader();
                let count = 0;
                let member = await reader.read();

                while (!member.done && count < 15) {
                    if (member.value && member.value.quads) {
                        const quads = member.value.quads as Quad[];
                        const store = new Store(quads);

                        const id = member.value.id?.value || "Unknown ID";
                        const types = store.getObjects(null, "http://www.w3.org/1999/02/22-rdf-syntax-ns#type", null);
                        const typeStr = types.length > 0 ? types[0].value.split(/#|\//).pop() || "Unknown" : "Unknown";

                        // Map generic properties dynamically
                        const properties: Record<string, { shortName: string; values: string[]; termTypes: string[] }> = {};
                        for (const quad of quads) {
                            if (quad.subject.value === id && quad.predicate.value !== "http://www.w3.org/1999/02/22-rdf-syntax-ns#type") {
                                const uri = quad.predicate.value;
                                if (!properties[uri]) {
                                    properties[uri] = {
                                        shortName: uri.split(/#|\//).pop() || uri,
                                        values: [],
                                        termTypes: []
                                    };
                                }
                                properties[uri].values.push(quad.object.value);
                                properties[uri].termTypes.push(quad.object.termType);
                            }
                        }

                        let latLng: [number, number] | undefined = undefined;

                        // 1. Try dcat#centroid (WKT)
                        const centroid = properties["http://www.w3.org/ns/dcat#centroid"]?.values[0];
                        if (centroid) {
                            const match = centroid.match(/POINT\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)/i);
                            if (match) {
                                const lng = parseFloat(match[1]);
                                const lat = parseFloat(match[2]);
                                if (!isNaN(lat) && !isNaN(lng)) latLng = [lat, lng];
                            }
                        }

                        // 2. Try Darwin Core decimalLatitude / decimalLongitude
                        if (!latLng) {
                            const latStr = properties["http://rs.tdwg.org/dwc/terms/decimalLatitude"]?.values[0] || properties["http://rs.tdwg.org/dwc/terms/latitude"]?.values[0];
                            const lngStr = properties["http://rs.tdwg.org/dwc/terms/decimalLongitude"]?.values[0] || properties["http://rs.tdwg.org/dwc/terms/longitude"]?.values[0];
                            if (latStr && lngStr) {
                                const lat = parseFloat(latStr);
                                const lng = parseFloat(lngStr);
                                if (!isNaN(lat) && !isNaN(lng)) latLng = [lat, lng];
                            }
                        }

                        results.push({
                            id,
                            type: typeStr,
                            sourceUrl: url,
                            latLng,
                            properties,
                            allQuads: quads
                        });
                        count++;
                    }

                    if (count >= 10) {
                        await reader.cancel();
                        break;
                    }

                    member = await reader.read();
                }
            });

            await Promise.all(fetchPromises);
            setEntities(results.slice(0, 10));
        } catch (e) {
            console.error("Failed to fetch Tree datasets:", e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleBboxChange = (val: string) => {
        setBboxStr(val);
        const match = val.match(/POLYGON\s*\(\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*,\s*-?[\d.]+\s+-?[\d.]+\s*,\s*(-?[\d.]+)\s+(-?[\d.]+)/i);
        if (match) {
            const w = parseFloat(match[1]);
            const s = parseFloat(match[2]);
            const e = parseFloat(match[3]);
            const n = parseFloat(match[4]);
            if (!isNaN(w) && !isNaN(s) && !isNaN(e) && !isNaN(n)) {
                setDrawnBounds(L.latLngBounds(L.latLng(s, w), L.latLng(n, e)));
            }
        } else if (!val.trim()) {
            setDrawnBounds(null);
        }
    };

    const handleBoundsSelected = (bounds: L.LatLngBounds) => {
        setDrawnBounds(bounds);
        setIsDrawing(false);
        const w = bounds.getWest().toFixed(4);
        const s = bounds.getSouth().toFixed(4);
        const e = bounds.getEast().toFixed(4);
        const n = bounds.getNorth().toFixed(4);
        setBboxStr(`POLYGON((${w} ${s}, ${e} ${s}, ${e} ${n}, ${w} ${n}, ${w} ${s}))`);
    };

    // Query must now be manually triggered via button

    const activeUrls = treeUrls.filter(u => u.active).map(u => u.url);
    const visibleEntities = entities.filter(e => activeUrls.includes(e.sourceUrl));

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[75vh]">
            {/* Left Sidebar: Dataset & Constraints (3 cols) */}
            <div className="flex flex-col gap-6 lg:col-span-3 lg:max-h-[calc(100vh-8rem)] overflow-y-auto lg:pr-1 pb-4">
                {/* Dataset Panel */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col flex-shrink-0">
                    <div className="p-5 border-b border-gray-100">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3 text-gray-900">
                                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                                    <Network className="w-5 h-5" />
                                </div>
                                <h2 className="font-bold text-lg">TREE Data Interfaces</h2>
                            </div>
                            <button
                                onClick={() => setShowForm(!showForm)}
                                className="inline-flex items-center justify-center w-8 h-8 bg-blue-50 text-blue-600 rounded-md hover:bg-blue-100 transition-colors"
                                title="Add URL"
                            >
                                <Plus className="w-5 h-5" />
                            </button>
                        </div>
                    </div>

                    {showForm && (
                        <div className="p-4 bg-gray-50 border-b border-gray-100">
                            <form onSubmit={(e) => {
                                e.preventDefault();
                                if (newUrl.trim()) {
                                    setTreeUrls([...treeUrls, { id: Date.now().toString(), url: newUrl.trim(), active: true }]);
                                    setNewUrl('');
                                    setShowForm(false);
                                }
                            }} className="space-y-3">
                                {dataServices.length > 0 && (
                                    <div>
                                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                                            Select from Catalog
                                        </label>
                                        <select
                                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm bg-white"
                                            onChange={(e) => {
                                                const svc = dataServices.find(s => s.id === e.target.value);
                                                if (svc) {
                                                    const url = svc.distribution?.[0]?.accessURL || svc.id;
                                                    setNewUrl(url);
                                                }
                                            }}
                                            defaultValue=""
                                        >
                                            <option value="" disabled>-- Choose a Data Service --</option>
                                            {dataServices.map((service) => (
                                                <option key={service.id} value={service.id}>
                                                    {service.title || service.id.split('/').pop()}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                                        Interface URL
                                    </label>
                                    <input
                                        type="url"
                                        value={newUrl}
                                        onChange={(e) => setNewUrl(e.target.value)}
                                        placeholder="https://..."
                                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        required
                                    />
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="submit"
                                        className="flex-1 px-3 py-1.5 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 transition-colors"
                                    >
                                        Add List
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setShowForm(false); setNewUrl(''); }}
                                        className="flex-1 px-3 py-1.5 bg-gray-200 text-gray-700 rounded text-sm hover:bg-gray-300 transition-colors"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    <div className="p-3 overflow-y-auto max-h-[150px]">
                        {treeUrls.length === 0 ? (
                            <p className="text-gray-400 text-center py-4 text-sm font-medium">
                                No interfaces added yet. Click + to add one.
                            </p>
                        ) : (
                            <div className="space-y-2.5">
                                {treeUrls.map(tu => (
                                    <div key={tu.id} className={`p-3 border rounded-lg transition-all ${tu.active ? 'border-blue-200 bg-blue-50/50' : 'border-gray-200 bg-gray-50'}`}>
                                        <div className="flex items-center justify-between gap-2">
                                            <p className={`text-xs truncate flex-1 font-mono ${tu.active ? 'text-gray-800' : 'text-gray-400'}`}>
                                                {tu.url}
                                            </p>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    onClick={() => setTreeUrls(treeUrls.map(u => u.id === tu.id ? { ...u, active: !u.active } : u))}
                                                    className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-white rounded transition-colors"
                                                    title={tu.active ? 'Disable' : 'Enable'}
                                                >
                                                    {tu.active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                                </button>
                                                <button
                                                    onClick={() => setTreeUrls(treeUrls.filter(u => u.id !== tu.id))}
                                                    className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-white rounded transition-colors"
                                                    title="Remove"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Constraints Panel */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex flex-col gap-4">
                    <div className="flex items-center gap-3 text-gray-900 border-b border-gray-100 pb-2">
                        <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                            <Search className="w-5 h-5" />
                        </div>
                        <h2 className="font-bold text-lg">Query Builder</h2>
                    </div>

                    <div className="flex flex-col gap-3">
                        <div className="p-3 rounded-lg border border-gray-100 bg-gray-50/50">
                            <div className="flex items-center gap-2 text-sm font-bold text-gray-800 mb-2">
                                <Calendar className="w-4 h-4 text-gray-500" />
                                Temporal Constraints
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">From</label>
                                    <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="w-full px-2 py-1.5 bg-white border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none" />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">To</label>
                                    <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="w-full px-2 py-1.5 bg-white border border-gray-200 rounded text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none" />
                                </div>
                            </div>
                        </div>

                        <div className="p-3 rounded-lg border border-gray-100 bg-gray-50/50">
                            <div className="flex items-center gap-2 text-sm font-bold text-gray-800 mb-2">
                                <MapPin className="w-4 h-4 text-gray-500" />
                                Geospatial Constraints
                            </div>
                            <div className="space-y-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-500 mb-1">Bounding Box</label>
                                    <input type="text" value={bboxStr} onChange={e => handleBboxChange(e.target.value)} placeholder="POLYGON((-180 -90, 180 -90, 180 90, -180 90, -180 -90))" className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-blue-500 focus:outline-none font-mono placeholder:text-gray-300" />
                                </div>
                                <button onClick={() => setIsDrawing(!isDrawing)} className={`w-full border border-gray-200 rounded-lg py-2 text-sm font-semibold transition-colors shadow-sm ${isDrawing ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                                    {isDrawing ? 'Done / Cancel Drawing' : 'Select on Map'}
                                </button>
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={handleApplySelection}
                        disabled={isLoading || treeUrls.filter(u => u.active).length === 0 || (!fromDate && !toDate && !drawnBounds)}
                        className={`w-full rounded-lg py-2 font-semibold transition shadow-sm flex justify-center items-center ${(isLoading || treeUrls.filter(u => u.active).length === 0 || (!fromDate && !toDate && !drawnBounds))
                            ? 'bg-gray-200 text-gray-400 cursor-not-allowed'
                            : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                    >
                        {isLoading ? <LoaderCircle className="w-5 h-5 animate-spin" /> : "Query Entities"}
                    </button>
                </div>
            </div>

            {/* Main Panel: Map View (5 cols) */}
            <div className={`lg:col-span-5 bg-[#e5e7eb] rounded-xl border border-gray-200 flex flex-col relative overflow-hidden shadow-inner min-h-[500px]`}>
                {isDrawing && (
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1000] bg-blue-600/90 text-white px-5 py-2.5 rounded-full shadow-lg font-medium animate-pulse pointer-events-none flex items-center gap-2">
                        <MapIcon className="w-4 h-4" />
                        Click and drag to draw an area
                    </div>
                )}
                <MapContainer center={[51.2, 3.2]} zoom={6} scrollWheelZoom={true} className="w-full h-full z-0">
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <MapBoxDrawer isActive={isDrawing} onBoundsSelected={handleBoundsSelected} />
                    {drawnBounds && !isDrawing && (
                        <Rectangle bounds={drawnBounds} pathOptions={{ color: '#059669', weight: 2, fillColor: '#34d399', fillOpacity: 0.2 }} />
                    )}
                    <MapFlyToActive activeEntityId={activeEntityId} entities={visibleEntities} />
                    {visibleEntities.map(entity => {
                        if (entity.latLng) {
                            return (
                                <Marker
                                    key={`marker-${entity.id}`}
                                    position={entity.latLng}
                                    eventHandlers={{ click: () => handleEntityClick(entity.id) }}
                                />
                            );
                        }
                        return null;
                    })}
                </MapContainer>
            </div>

            {/* Right Sidebar: Data Entities Panel (4 cols) */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col lg:col-span-4 h-[600px] lg:h-[calc(100vh-8rem)] lg:sticky lg:top-8 overflow-hidden">
                <div className="flex items-center gap-3 p-5 border-b border-gray-100 flex-shrink-0">
                    <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                        <Database className="w-5 h-5" />
                    </div>
                    <h2 className="font-bold text-lg text-gray-900">Data Entities</h2>
                </div>

                <div className="relative flex-1 bg-gray-50/50">
                    <div className="absolute inset-0 p-4 overflow-y-auto space-y-4">
                        {isLoading ? (
                            <div className="flex flex-col items-center justify-center py-12 text-gray-500">
                                <LoaderCircle className="w-8 h-8 animate-spin mb-4 text-indigo-500" />
                                <p className="text-sm font-medium">Querying interface...</p>
                            </div>
                        ) : visibleEntities.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-12 text-gray-400 text-center">
                                <Database className="w-12 h-12 mb-3 opacity-20" />
                                <p className="text-sm">Apply a selection to query entities over the TREE interfaces.</p>
                            </div>
                        ) : (
                            visibleEntities.map((entity, idx) => (
                                <EntityCard
                                    key={idx}
                                    entity={entity}
                                    isHighlighted={activeEntityId === entity.id}
                                    onClick={() => handleEntityClick(entity.id)}
                                    onAphiaClick={setAphiaModalUrl}
                                />
                            ))
                        )}
                    </div>
                </div>
            </div>
            {aphiaModalUrl && (
                <AphiaModal url={aphiaModalUrl} onClose={() => setAphiaModalUrl(null)} />
            )}
        </div >
    );
}
