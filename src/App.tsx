import React, { useMemo, useRef, useState } from 'react';

type PartyBloc = 'Izquierda' | 'Derecha' | 'Nacionalista/Regionalista';
type CompareBloc = 'A' | 'N' | 'B';
type PresetKey = 'simulacion' | 'referencia2023' | 'blanco';
type PartyFilter = 'ALL' | PartyBloc;

interface Party {
  id: string;
  shortName: string;
  fullName: string;
  color: string;
  bloc: PartyBloc;
  seats: number;
  selected: boolean;
  compareBloc: CompareBloc;
  isDefault: boolean;
}

interface SeatPosition {
  x: number;
  y: number;
  angle: number;
  rowIdx: number;
}

const TOTAL_CONGRESS_SEATS = 350;
const ABSOLUTE_MAJORITY = 176;

const INITIAL_PARTIES: Party[] = [
  { id: 'pp', shortName: 'PP', fullName: 'Partido Popular', color: '#0055A7', bloc: 'Derecha', seats: 136, selected: false, compareBloc: 'B', isDefault: true },
  { id: 'psoe', shortName: 'PSOE', fullName: 'Partido Socialista Obrero Español', color: '#E30613', bloc: 'Izquierda', seats: 120, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'vox', shortName: 'Vox', fullName: 'Vox', color: '#63BE21', bloc: 'Derecha', seats: 33, selected: false, compareBloc: 'B', isDefault: true },
  { id: 'frente_amplio', shortName: 'Frente Amplio', fullName: 'Frente Amplio', color: '#7B2CBF', bloc: 'Izquierda', seats: 26, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'erc', shortName: 'ERC', fullName: 'Esquerra Republicana de Catalunya', color: '#FFB232', bloc: 'Izquierda', seats: 8, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'junts', shortName: 'Junts', fullName: 'Junts per Catalunya', color: '#00C3B2', bloc: 'Nacionalista/Regionalista', seats: 7, selected: false, compareBloc: 'N', isDefault: true },
  { id: 'bildu', shortName: 'EH Bildu', fullName: 'Euskal Herria Bildu', color: '#B5CF18', bloc: 'Izquierda', seats: 6, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'pnv', shortName: 'PNV', fullName: 'EAJ-PNV', color: '#008037', bloc: 'Nacionalista/Regionalista', seats: 5, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'bng', shortName: 'BNG', fullName: 'Bloque Nacionalista Galego', color: '#76B3DD', bloc: 'Nacionalista/Regionalista', seats: 3, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'adelante', shortName: 'Adelante Andalucía', fullName: 'Adelante Andalucía', color: '#2E8B57', bloc: 'Izquierda', seats: 3, selected: true, compareBloc: 'A', isDefault: true },
  { id: 'cc', shortName: 'C. Canaria', fullName: 'Coalición Canaria', color: '#F5C400', bloc: 'Nacionalista/Regionalista', seats: 1, selected: false, compareBloc: 'N', isDefault: true },
];

const PRESETS: Record<PresetKey, Record<string, number>> = {
  simulacion: {
    pp: 136,
    psoe: 120,
    vox: 33,
    frente_amplio: 26,
    erc: 8,
    junts: 7,
    bildu: 6,
    pnv: 5,
    bng: 3,
    adelante: 3,
    cc: 1,
  },
  referencia2023: {
    pp: 137,
    psoe: 121,
    vox: 33,
    frente_amplio: 31,
    erc: 7,
    junts: 7,
    bildu: 6,
    pnv: 5,
    bng: 1,
    adelante: 0,
    cc: 1,
  },
  blanco: {
    pp: 0,
    psoe: 0,
    vox: 0,
    frente_amplio: 0,
    erc: 0,
    junts: 0,
    bildu: 0,
    pnv: 0,
    bng: 0,
    adelante: 0,
    cc: 0,
  },
};

function computeHemicycleCoordinates(): SeatPosition[] {
  const cx = 300;
  const cy = 295;
  const rows = [
    { radius: 112, count: 30 },
    { radius: 134, count: 34 },
    { radius: 156, count: 38 },
    { radius: 178, count: 42 },
    { radius: 200, count: 46 },
    { radius: 222, count: 50 },
    { radius: 244, count: 53 },
    { radius: 266, count: 57 },
  ];

  const allSeats: SeatPosition[] = [];
  rows.forEach((row, rowIdx) => {
    for (let i = 0; i < row.count; i++) {
      const t = (i + 0.5) / row.count;
      const angle = Math.PI * (1 - t);
      const x = cx + row.radius * Math.cos(angle);
      const y = cy - row.radius * Math.sin(angle);
      allSeats.push({ x, y, angle, rowIdx });
    }
  });

  allSeats.sort((a, b) => {
    if (Math.abs(b.angle - a.angle) > 0.0001) {
      return b.angle - a.angle;
    }
    return a.rowIdx - b.rowIdx;
  });

  return allSeats;
}

const HEMICYCLE_POSITIONS = computeHemicycleCoordinates();

const BLOC_BADGE_CLASSES: Record<PartyBloc, string> = {
  Izquierda: 'bg-rose-50 text-rose-700 border-rose-200/70',
  Derecha: 'bg-blue-50 text-blue-700 border-blue-200/70',
  'Nacionalista/Regionalista': 'bg-amber-50 text-amber-700 border-amber-200/70',
};

const STORAGE_JSON_URL_KEY = 'pactometro_29n_json_url';
const OFFICIAL_RTVE_URL =
  'https://resultados-elecciones.rtve.es/datos/congreso/2026/11/resultados/2026-resultados.json';

interface GroundingSource {
  title: string;
  uri: string;
}

interface ParsedLiveParty {
  keys: string[];
  shortName: string;
  fullName: string;
  seats: number;
}

function normalizePartyKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const PARTY_ID_ALIASES: Record<string, string[]> = {
  pp: ['pp', 'partidopopular'],
  psoe: ['psoe', 'partidosocialistaobreroespanol'],
  vox: ['vox'],
  frente_amplio: ['frenteamplio', 'famplio', 'fa', 'frente', 'sumar'],
  erc: ['erc', 'esquerrarepublicanadecatalunya', 'esquerra'],
  junts: ['junts', 'juntspercatalunya', 'jxcat'],
  bildu: ['ehbildu', 'bildu', 'euskalherriabildu'],
  pnv: ['pnv', 'eajpnv'],
  bng: ['bng', 'bloquenacionalistagalego'],
  adelante: ['adelanteandalucia', 'adelante', 'aa'],
  cc: ['ccanaria', 'coalicioncanaria', 'cc', 'cca', 'cca1can'],
  percat: ['percat'],
};

const DYNAMIC_PARTY_META: Record<
  string,
  { shortName?: string; fullName?: string; color: string; bloc: PartyBloc }
> = {
  compfv: {
    shortName: 'COMP-FV',
    fullName: 'Compromís - EUPV - Podem - ERPV',
    color: '#E65100',
    bloc: 'Izquierda',
  },
  compromiseupvpodemerpv: {
    shortName: 'COMP-FV',
    fullName: 'Compromís - EUPV - Podem - ERPV',
    color: '#E65100',
    bloc: 'Izquierda',
  },
  upnpp: {
    shortName: 'UPN-PP',
    fullName: 'Unión del Pueblo Navarro - PP',
    color: '#004B87',
    bloc: 'Derecha',
  },
  upn: {
    shortName: 'UPN',
    fullName: 'Unión del Pueblo Navarro',
    color: '#004B87',
    bloc: 'Derecha',
  },
  salf: {
    shortName: 'SALF',
    fullName: 'Se Acabó La Fiesta',
    color: '#4A3728',
    bloc: 'Derecha',
  },
  upc: {
    shortName: 'UPC',
    fullName: 'Unidas por Canarias',
    color: '#00A859',
    bloc: 'Izquierda',
  },
  teruelexiste: {
    shortName: 'Teruel Existe',
    fullName: 'Teruel Existe',
    color: '#1B7A43',
    bloc: 'Nacionalista/Regionalista',
  },
  percat: {
    shortName: 'PerCat',
    fullName: 'PerCat',
    color: '#9B1B30',
    bloc: 'Nacionalista/Regionalista',
  },
  podemos: {
    shortName: 'Podemos',
    fullName: 'Podemos',
    color: '#6B2D8F',
    bloc: 'Izquierda',
  },
  cup: {
    shortName: 'CUP',
    fullName: "Candidatura d'Unitat Popular",
    color: '#FFCC00',
    bloc: 'Izquierda',
  },
  ac: {
    shortName: 'Aliança Cat.',
    fullName: 'Aliança Catalana',
    color: '#004B93',
    bloc: 'Nacionalista/Regionalista',
  },
  aliancacatalana: {
    shortName: 'Aliança Cat.',
    fullName: 'Aliança Catalana',
    color: '#004B93',
    bloc: 'Nacionalista/Regionalista',
  },
};

function parseEscrutinioPayload(payload: unknown): {
  escrutado: number | null;
  seatsByNormalizedKey: Map<string, number>;
  entries: ParsedLiveParty[];
  fuenteLabel: string | null;
  fuentes: GroundingSource[];
} {
  if (!payload || typeof payload !== 'object') {
    throw new Error('El formato JSON recibido no es un objeto válido.');
  }
  const obj = payload as Record<string, unknown>;
  const root =
    obj.resultados && typeof obj.resultados === 'object' && !Array.isArray(obj.resultados)
      ? (obj.resultados as Record<string, unknown>)
      : obj;

  const rawPct =
    root.escrutado ??
    root.porcentajeEscrutado ??
    root.porcentaje_escrutado ??
    root.porcentaje ??
    root.scrutinized ??
    obj.escrutado ??
    obj.porcentajeEscrutado ??
    obj.porcentaje_escrutado;

  let escrutado: number | null = null;
  if (typeof rawPct === 'number' && Number.isFinite(rawPct)) {
    escrutado = Math.max(0, Math.min(100, rawPct));
  } else if (typeof rawPct === 'string') {
    const num = parseFloat(rawPct.replace(',', '.').replace('%', '').trim());
    if (Number.isFinite(num)) {
      escrutado = Math.max(0, Math.min(100, num));
    }
  }

  const seatsByNormalizedKey = new Map<string, number>();
  const entries: ParsedLiveParty[] = [];
  const seatSource =
    root.partidos ??
    root.escanos ??
    root.escaños ??
    root.seats ??
    obj.partidos ??
    obj.escanos ??
    obj.escaños ??
    obj.seats ??
    root;

  const ignoreKeys = new Set([
    'escrutado',
    'porcentajeescrutado',
    'porcentaje',
    'participacion',
    'scrutinized',
    'fuente',
    'fuentes',
    'updatedat',
    'lastmodifiedtime',
    'anyo',
    'escanostotal',
    'timestamp',
    'fecha',
    'hora',
  ]);

  if (Array.isArray(seatSource)) {
    for (const item of seatSource) {
      if (!item || typeof item !== 'object') continue;
      const entry = item as Record<string, unknown>;
      const rawLabels = [
        entry.id_partido_n,
        entry.siglas_n,
        entry.siglas,
        entry.id,
        entry.shortName,
        entry.nombre,
        entry.party,
      ]
        .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
        .map((v) => v.trim());

      const val = Number(entry.escanos ?? entry.escaños ?? entry.seats ?? entry.diputados);
      if (rawLabels.length > 0 && Number.isFinite(val) && val >= 0) {
        const rounded = Math.round(val);
        const normKeys = Array.from(new Set(rawLabels.map(normalizePartyKey).filter(Boolean)));
        for (const k of normKeys) {
          seatsByNormalizedKey.set(k, rounded);
        }
        const shortName = String(
          entry.siglas_n ?? entry.shortName ?? entry.siglas ?? entry.nombre ?? entry.id ?? rawLabels[0]
        ).trim();
        const fullName = String(
          entry.siglas ?? entry.nombre ?? entry.siglas_n ?? shortName
        ).trim();
        entries.push({ keys: normKeys, shortName, fullName, seats: rounded });
      }
    }
  } else if (seatSource && typeof seatSource === 'object') {
    for (const [k, v] of Object.entries(seatSource as Record<string, unknown>)) {
      const normKey = normalizePartyKey(k);
      if (!normKey || ignoreKeys.has(normKey)) continue;
      const num = typeof v === 'number' ? v : typeof v === 'string' ? parseInt(v, 10) : NaN;
      if (Number.isFinite(num) && num >= 0) {
        const rounded = Math.round(num);
        seatsByNormalizedKey.set(normKey, rounded);
        entries.push({ keys: [normKey], shortName: k.trim(), fullName: k.trim(), seats: rounded });
      }
    }
  }

  const fuenteLabel = typeof obj.fuente === 'string' && obj.fuente.trim() ? obj.fuente.trim() : null;

  const fuentes: GroundingSource[] = Array.isArray(obj.fuentes)
    ? (obj.fuentes as unknown[])
        .filter((f): f is GroundingSource => {
          return (
            Boolean(f) &&
            typeof f === 'object' &&
            typeof (f as GroundingSource).uri === 'string' &&
            (f as GroundingSource).uri.length > 0
          );
        })
        .slice(0, 5)
    : [];

  return { escrutado, seatsByNormalizedKey, entries, fuenteLabel, fuentes };
}

export default function App() {
  const [parties, setParties] = useState<Party[]>(() => INITIAL_PARTIES.map((p) => ({ ...p })));
  const [currentFilter, setCurrentFilter] = useState<PartyFilter>('ALL');
  const [currentPreset, setCurrentPreset] = useState<PresetKey>('simulacion');
  const [hoverInfo, setHoverInfo] = useState<string>('Pasa el cursor sobre un escaño');
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);

  // Add party form state
  const [newShortName, setNewShortName] = useState<string>('');
  const [newFullName, setNewFullName] = useState<string>('');
  const [newSeats, setNewSeats] = useState<string>('1');
  const [newColor, setNewColor] = useState<string>('#6366f1');
  const [newBloc, setNewBloc] = useState<PartyBloc>('Nacionalista/Regionalista');
  const [seatLimitWarning, setSeatLimitWarning] = useState<string | null>(null);
  const [modalSeatError, setModalSeatError] = useState<string | null>(null);

  // Live escrutinio & settings state
  const [customJsonUrl, setCustomJsonUrl] = useState<string>(() => {
    try {
      return window.localStorage.getItem(STORAGE_JSON_URL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [draftJsonUrl, setDraftJsonUrl] = useState<string>('');
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [isUpdatingLive, setIsUpdatingLive] = useState<boolean>(false);
  const [escrutadoPct, setEscrutadoPct] = useState<number | null>(null);
  const [lastUpdatedTime, setLastUpdatedTime] = useState<string | null>(null);
  const [liveSourceLabel, setLiveSourceLabel] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string>('Acción completada');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const toastTimerRef = useRef<number | null>(null);
  const shortNameInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2500);
  };

  // Derived stats
  const totalAssigned = useMemo(
    () => parties.reduce((acc, p) => acc + (Number.isFinite(p.seats) ? p.seats : 0), 0),
    [parties]
  );
  const unassigned = TOTAL_CONGRESS_SEATS - totalAssigned;
  const isOverflow = totalAssigned > TOTAL_CONGRESS_SEATS;

  const selectedParties = useMemo(
    () => parties.filter((p) => p.selected).sort((a, b) => b.seats - a.seats),
    [parties]
  );

  const selectedWithSeats = useMemo(
    () => selectedParties.filter((p) => p.seats > 0),
    [selectedParties]
  );

  const pactSeats = useMemo(
    () => selectedParties.reduce((acc, p) => acc + p.seats, 0),
    [selectedParties]
  );

  const pactDiff = pactSeats - ABSOLUTE_MAJORITY;
  const hasAbsoluteMajority = pactSeats >= ABSOLUTE_MAJORITY;
  const restOfCongress = Math.max(0, totalAssigned - pactSeats);

  // Hemicycle flat seat colors and labels
  const hemicycleData = useMemo(() => {
    const colors: string[] = [];
    const labels: string[] = [];
    for (const party of selectedWithSeats) {
      for (let i = 0; i < party.seats; i++) {
        if (colors.length < TOTAL_CONGRESS_SEATS) {
          colors.push(party.color);
          labels.push(`${party.shortName} (${party.seats} esc.)`);
        }
      }
    }
    return { colors, labels };
  }, [selectedWithSeats]);

  // Filtered parties for grid
  const filteredParties = useMemo(
    () => parties.filter((p) => currentFilter === 'ALL' || p.bloc === currentFilter),
    [parties, currentFilter]
  );

  // Block comparator stats
  const blocAParties = useMemo(
    () => parties.filter((p) => p.compareBloc === 'A' && p.seats > 0).sort((a, b) => b.seats - a.seats),
    [parties]
  );
  const blocBParties = useMemo(
    () => parties.filter((p) => p.compareBloc === 'B' && p.seats > 0).sort((a, b) => b.seats - a.seats),
    [parties]
  );
  const totalA = useMemo(() => blocAParties.reduce((acc, p) => acc + p.seats, 0), [blocAParties]);
  const totalB = useMemo(() => blocBParties.reduce((acc, p) => acc + p.seats, 0), [blocBParties]);
  const totalNeutral = Math.max(0, totalAssigned - totalA - totalB);

  // Handlers
  const togglePartySelection = (partyId: string) => {
    setParties((prev) =>
      prev.map((p) => (p.id === partyId ? { ...p, selected: !p.selected } : p))
    );
  };

  const adjustSeats = (partyId: string, delta: number) => {
    const target = parties.find((p) => p.id === partyId);
    if (!target) return;
    const otherSeats = parties.reduce((acc, p) => (p.id === partyId ? acc : acc + p.seats), 0);
    const maxAllowed = Math.max(0, TOTAL_CONGRESS_SEATS - otherSeats);

    if (delta > 0 && target.seats + delta > maxAllowed) {
      setSeatLimitWarning(
        `Límite de 350 escaños alcanzado: no se pueden añadir más escaños a ${target.shortName}. Resta escaños a otro partido primero.`
      );
      return;
    }

    const nextVal = Math.max(0, Math.min(maxAllowed, target.seats + delta));
    setSeatLimitWarning(null);
    setParties((prev) =>
      prev.map((p) => (p.id === partyId ? { ...p, seats: nextVal } : p))
    );
  };

  const setPartySeats = (partyId: string, rawValue: string) => {
    const target = parties.find((p) => p.id === partyId);
    if (!target) return;
    let val = parseInt(rawValue, 10);
    if (Number.isNaN(val) || val < 0) val = 0;

    const otherSeats = parties.reduce((acc, p) => (p.id === partyId ? acc : acc + p.seats), 0);
    const maxAllowed = Math.max(0, TOTAL_CONGRESS_SEATS - otherSeats);

    if (val > maxAllowed) {
      val = maxAllowed;
      setSeatLimitWarning(
        `No se pueden superar los 350 escaños en total. ${target.shortName} se ha limitado al máximo disponible (${maxAllowed} escaños). Resta escaños a otro partido para añadir más.`
      );
    } else {
      setSeatLimitWarning(null);
    }

    setParties((prev) =>
      prev.map((p) => (p.id === partyId ? { ...p, seats: val } : p))
    );
  };

  const clearPactSelection = () => {
    setParties((prev) => prev.map((p) => ({ ...p, selected: false })));
    showToast('Selección de pacto limpiada');
  };

  const selectQuickCombination = (type: 'progresista' | 'conservador' | 'gran_coalicion') => {
    if (type === 'progresista') {
      const ids = ['psoe', 'frente_amplio', 'erc', 'bildu', 'pnv', 'bng', 'adelante'];
      setParties((prev) => prev.map((p) => ({ ...p, selected: ids.includes(p.id) })));
      showToast('Seleccionado Bloque Progresista / Plurinacional');
    } else if (type === 'conservador') {
      const ids = ['pp', 'vox'];
      setParties((prev) => prev.map((p) => ({ ...p, selected: ids.includes(p.id) })));
      showToast('Seleccionado Bloque Conservador / Derechas');
    } else if (type === 'gran_coalicion') {
      const ids = ['pp', 'psoe'];
      setParties((prev) => prev.map((p) => ({ ...p, selected: ids.includes(p.id) })));
      showToast('Seleccionada suma PP + PSOE');
    }
  };

  const applyPreset = (presetKey: PresetKey) => {
    setCurrentPreset(presetKey);
    setSeatLimitWarning(null);
    const presetData = PRESETS[presetKey];
    setParties((prev) => {
      let runningTotal = 0;
      const updatedDefaults = prev.map((p) => {
        if (Object.prototype.hasOwnProperty.call(presetData, p.id)) {
          runningTotal += presetData[p.id];
          return { ...p, seats: presetData[p.id] };
        }
        if (presetKey === 'blanco') {
          return { ...p, seats: 0 };
        }
        return p;
      });
      return updatedDefaults.map((p) => {
        if (Object.prototype.hasOwnProperty.call(presetData, p.id) || presetKey === 'blanco') {
          return p;
        }
        const remaining = Math.max(0, TOTAL_CONGRESS_SEATS - runningTotal);
        const capped = Math.min(p.seats, remaining);
        runningTotal += capped;
        return { ...p, seats: capped };
      });
    });

    const labels: Record<PresetKey, string> = {
      simulacion: 'Cargada simulación base editable',
      referencia2023: 'Cargado reparto de referencia 2023',
      blanco: 'Todos los escaños puestos a 0',
    };
    showToast(labels[presetKey]);
  };

  const setCompareBloc = (partyId: string, blocCode: CompareBloc) => {
    setParties((prev) =>
      prev.map((p) => (p.id === partyId ? { ...p, compareBloc: blocCode } : p))
    );
  };

  const autoAssignBlocks = () => {
    setParties((prev) =>
      prev.map((p) => ({
        ...p,
        compareBloc: p.bloc === 'Izquierda' ? 'A' : p.bloc === 'Derecha' ? 'B' : 'N',
      }))
    );
    showToast('Bloques asignados automáticamente (Izq vs Der)');
  };

  const resetBlocks = () => {
    setParties((prev) => prev.map((p) => ({ ...p, compareBloc: 'N' })));
    showToast('Comparador de bloques reiniciado');
  };

  const normalizeTo350 = () => {
    setParties((prev) => {
      const total = prev.reduce((acc, p) => acc + p.seats, 0);
      if (total <= TOTAL_CONGRESS_SEATS) return prev;
      const factor = TOTAL_CONGRESS_SEATS / total;
      let runningSum = 0;
      return prev.map((p, idx) => {
        if (idx === prev.length - 1) {
          return { ...p, seats: Math.max(0, TOTAL_CONGRESS_SEATS - runningSum) };
        }
        const adjusted = Math.floor(p.seats * factor);
        runningSum += adjusted;
        return { ...p, seats: adjusted };
      });
    });
    showToast('Escaños ajustados proporcionalmente a 350');
  };

  const openAddPartyModal = () => {
    const remaining = Math.max(0, TOTAL_CONGRESS_SEATS - totalAssigned);
    setNewSeats(String(Math.min(1, remaining)));
    setModalSeatError(null);
    setIsAddModalOpen(true);
    window.setTimeout(() => shortNameInputRef.current?.focus(), 0);
  };

  const closeAddPartyModal = () => {
    setIsAddModalOpen(false);
    setModalSeatError(null);
    setNewShortName('');
    setNewFullName('');
    setNewSeats('1');
    setNewColor('#6366f1');
    setNewBloc('Nacionalista/Regionalista');
  };

  const handleAddParty = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedShort = newShortName.trim();
    if (!trimmedShort) return;
    const trimmedFull = newFullName.trim() || trimmedShort;
    const seats = Math.max(0, parseInt(newSeats, 10) || 0);
    const remaining = Math.max(0, TOTAL_CONGRESS_SEATS - totalAssigned);

    if (seats > remaining) {
      setModalSeatError(
        `No se pueden superar los 350 escaños en total. Solo quedan ${remaining} escaños libres (resta escaños a otro partido o añade con ${remaining} o menos).`
      );
      return;
    }

    const newParty: Party = {
      id: `custom_${Date.now()}`,
      shortName: trimmedShort,
      fullName: trimmedFull,
      color: newColor,
      bloc: newBloc,
      seats,
      selected: true,
      compareBloc: newBloc === 'Izquierda' ? 'A' : newBloc === 'Derecha' ? 'B' : 'N',
      isDefault: false,
    };

    setSeatLimitWarning(null);
    setParties((prev) => [...prev, newParty]);
    closeAddPartyModal();
    showToast(`Añadido ${trimmedShort} (${seats} escaños)`);
  };

  const removeCustomParty = (partyId: string) => {
    setSeatLimitWarning(null);
    setParties((prev) => prev.filter((p) => p.id !== partyId));
    showToast('Formación eliminada');
  };

  const openSettingsModal = () => {
    setDraftJsonUrl(customJsonUrl);
    setSettingsError(null);
    setIsSettingsModalOpen(true);
  };

  const closeSettingsModal = () => {
    setIsSettingsModalOpen(false);
    setSettingsError(null);
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftJsonUrl.trim();
    if (trimmed && !/^https?:\/\/.+/i.test(trimmed)) {
      setSettingsError(
        'Introduce una URL válida que empiece por http:// o https://, o déjala vacía para usar la fuente oficial RTVE 29N.'
      );
      return;
    }
    setCustomJsonUrl(trimmed);
    try {
      if (trimmed) {
        window.localStorage.setItem(STORAGE_JSON_URL_KEY, trimmed);
      } else {
        window.localStorage.removeItem(STORAGE_JSON_URL_KEY);
      }
    } catch {
      // ignore storage errors
    }
    closeSettingsModal();
    showToast(
      trimmed
        ? 'URL JSON guardada para escrutinio en directo'
        : 'Fuente configurada: RTVE / Ministerio del Interior (Oficial 29N)'
    );
  };

  const handleClearJsonUrl = () => {
    setDraftJsonUrl('');
    setCustomJsonUrl('');
    setSettingsError(null);
    try {
      window.localStorage.removeItem(STORAGE_JSON_URL_KEY);
    } catch {
      // ignore storage errors
    }
    closeSettingsModal();
    showToast('Fuente oficial activada: RTVE / Ministerio del Interior 29N');
  };

  const applyLiveResultsCleanly = (payload: unknown, fallbackSourceLabel: string) => {
    const { escrutado, seatsByNormalizedKey, entries, fuenteLabel, fuentes } =
      parseEscrutinioPayload(payload);

    if (seatsByNormalizedKey.size === 0 && escrutado === null) {
      throw new Error(
        'No se encontraron datos válidos de escaños ni porcentaje escrutado en la respuesta.'
      );
    }

    setParties((prev) => {
      const matchedEntryIndices = new Set<number>();

      const updated = prev.map((party) => {
        const candidates = new Set<string>([
          normalizePartyKey(party.id),
          normalizePartyKey(party.id.replace(/^live_/, '')),
          normalizePartyKey(party.shortName),
          normalizePartyKey(party.fullName),
          ...(PARTY_ID_ALIASES[party.id] ?? []),
        ]);

        let resolvedSeats: number | null = null;
        entries.forEach((entry, idx) => {
          if (entry.keys.some((k) => candidates.has(k))) {
            matchedEntryIndices.add(idx);
            if (resolvedSeats === null) {
              resolvedSeats = entry.seats;
            }
          }
        });

        if (resolvedSeats === null) {
          for (const key of candidates) {
            if (seatsByNormalizedKey.has(key)) {
              resolvedSeats = seatsByNormalizedKey.get(key) ?? null;
              break;
            }
          }
        }

        if (resolvedSeats === null) {
          return entries.length >= 5 ? { ...party, seats: 0 } : party;
        }
        // Preserva selected y compareBloc intactos
        return { ...party, seats: resolvedSeats };
      });

      // Añadir automáticamente otros partidos oficiales que obtengan escaños (>0) sin alterar el pacto seleccionado
      entries.forEach((entry, idx) => {
        if (matchedEntryIndices.has(idx) || entry.seats <= 0 || entry.keys.length === 0) return;

        const metaKey = entry.keys.find((k) => Object.prototype.hasOwnProperty.call(DYNAMIC_PARTY_META, k));
        const meta = metaKey ? DYNAMIC_PARTY_META[metaKey] : undefined;
        const primaryKey = entry.keys[0];
        const generatedId = `live_${primaryKey}`;

        const alreadyExists = updated.some(
          (p) =>
            p.id === generatedId ||
            entry.keys.includes(normalizePartyKey(p.shortName)) ||
            entry.keys.includes(normalizePartyKey(p.id.replace(/^live_/, '')))
        );
        if (alreadyExists) return;

        const bloc: PartyBloc = meta?.bloc ?? 'Nacionalista/Regionalista';
        updated.push({
          id: generatedId,
          shortName: meta?.shortName ?? entry.shortName.slice(0, 18),
          fullName: meta?.fullName ?? entry.fullName,
          color: meta?.color ?? '#6366f1',
          bloc,
          seats: entry.seats,
          selected: false,
          compareBloc: bloc === 'Izquierda' ? 'A' : bloc === 'Derecha' ? 'B' : 'N',
          isDefault: false,
        });
      });

      // Garantizar límite constitucional de 350 escaños
      const sum = updated.reduce((acc, p) => acc + p.seats, 0);
      if (sum > TOTAL_CONGRESS_SEATS) {
        const factor = TOTAL_CONGRESS_SEATS / sum;
        let running = 0;
        return updated.map((p, idx) => {
          if (idx === updated.length - 1) {
            return { ...p, seats: Math.max(0, TOTAL_CONGRESS_SEATS - running) };
          }
          const scaled = Math.floor(p.seats * factor);
          running += scaled;
          return { ...p, seats: scaled };
        });
      }

      return updated;
    });

    const nowFormatted = new Date().toLocaleTimeString('es-ES', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    setSeatLimitWarning(null);
    setLiveError(null);
    if (escrutado !== null) {
      setEscrutadoPct(escrutado);
    }
    setLastUpdatedTime(nowFormatted);
    setLiveSourceLabel(fuenteLabel ?? fallbackSourceLabel);
    setGroundingSources(
      fuentes.length > 0
        ? fuentes
        : fallbackSourceLabel.includes('RTVE')
        ? [
            {
              title: 'RTVE · Resultados Oficiales Elecciones Generales 29N (Congreso)',
              uri: 'https://resultados-elecciones.rtve.es/generales/2026/congreso/',
            },
          ]
        : []
    );

    const pctText =
      escrutado !== null
        ? `${escrutado.toFixed(2).replace('.', ',')}% escrutado`
        : 'escaños sincronizados';
    showToast(`Escrutinio oficial actualizado (${pctText})`);
  };

  const fetchJsonWithCorsFallback = async (
    url: string
  ): Promise<{ data: unknown; usedProxy: boolean }> => {
    try {
      const directRes = await fetch(url, { cache: 'no-store' });
      if (!directRes.ok) {
        throw new Error(`HTTP ${directRes.status}`);
      }
      return { data: await directRes.json(), usedProxy: false };
    } catch {
      const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
      const proxyRes = await fetch(proxyUrl, { cache: 'no-store' });
      if (!proxyRes.ok) {
        throw new Error(
          `No se pudo descargar el JSON ni directamente ni vía AllOrigins (HTTP ${proxyRes.status}).`
        );
      }
      const rawText = await proxyRes.text();
      try {
        return { data: JSON.parse(rawText), usedProxy: true };
      } catch {
        throw new Error('La fuente externa no devolvió un JSON válido.');
      }
    }
  };

  const handleUpdateLiveResults = async () => {
    if (isUpdatingLive) return;
    setIsUpdatingLive(true);
    setLiveError(null);

    try {
      const configuredUrl = customJsonUrl.trim();
      if (configuredUrl) {
        const { data, usedProxy } = await fetchJsonWithCorsFallback(configuredUrl);
        applyLiveResultsCleanly(
          data,
          usedProxy ? 'URL JSON (vía proxy CORS)' : 'URL JSON directa'
        );
      } else {
        try {
          const res = await fetch('/api/escrutinio', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            cache: 'no-store',
          });
          const data = (await res.json()) as Record<string, unknown>;
          if (!res.ok) {
            throw new Error(
              typeof data.error === 'string'
                ? data.error
                : `Error del servidor (${res.status})`
            );
          }
          applyLiveResultsCleanly(data, 'RTVE / Ministerio del Interior (Oficial 29N)');
        } catch {
          // Respaldo directo desde navegador contra el JSON oficial público de RTVE
          const { data } = await fetchJsonWithCorsFallback(OFFICIAL_RTVE_URL);
          applyLiveResultsCleanly(data, 'RTVE / Ministerio del Interior (Oficial 29N)');
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Error inesperado al actualizar el escrutinio.';
      setLiveError(message);
      showToast('Error al actualizar el escrutinio');
    } finally {
      setIsUpdatingLive(false);
    }
  };

  // Investiture note
  let investitureNoteText = 'Selecciona partidos para calcular';
  let investitureNoteClass = 'font-bold text-slate-500';
  if (pactSeats > 0) {
    if (pactSeats >= ABSOLUTE_MAJORITY) {
      investitureNoteText = 'Investidura en 1ª votación (Mayoría absoluta)';
      investitureNoteClass = 'font-bold text-emerald-600';
    } else if (pactSeats > restOfCongress) {
      investitureNoteText = 'Mayoría simple (requiere abstenciones)';
      investitureNoteClass = 'font-bold text-amber-600';
    } else {
      investitureNoteText = `Insuficiente (faltan ${ABSOLUTE_MAJORITY - pactSeats} para absoluta)`;
      investitureNoteClass = 'font-bold text-rose-600';
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Barra Superior Institucional / Especial Electoral */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-3">
            {/* Icono Hemiciclo SVG */}
            <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-sm">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 18a9 9 0 0 1 18 0" strokeLinecap="round" />
                <path d="M7 18a5 5 0 0 1 10 0" strokeLinecap="round" />
                <line x1="12" y1="5" x2="12" y2="18" strokeDasharray="2 2" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900">
                  Elecciones 29N
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
                  ESPECIAL EN DIRECTO
                </span>
              </div>
              <p className="text-xs sm:text-sm font-medium text-slate-500 mt-0.5">
                Pactómetro · Congreso de los Diputados · Mayoría Absoluta: 176 escaños
              </p>
            </div>
          </div>

          {/* Controles de Escrutinio en Directo + Ajustes */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Etiqueta de % Escrutado y Hora de Última Consulta */}
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Escrutado:</span>
                <span className="font-extrabold text-slate-900 tabular-nums">
                  {escrutadoPct !== null ? `${escrutadoPct.toFixed(2).replace('.', ',')}%` : '--%'}
                </span>
              </div>
              <span className="h-3.5 w-px bg-slate-300" />
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500 font-medium">Últ. consulta:</span>
                <span className="font-bold text-slate-700 tabular-nums">
                  {lastUpdatedTime ?? 'Sin consultar'}
                </span>
              </div>
            </div>

            {/* Botón destacado Actualizar escrutinio */}
            <button
              type="button"
              onClick={handleUpdateLiveResults}
              disabled={isUpdatingLive}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 hover:bg-slate-800 disabled:bg-slate-600 text-white shadow-sm transition-all cursor-pointer disabled:cursor-wait active:scale-[0.99]"
            >
              {isUpdatingLive ? (
                <>
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span>Consultando escrutinio...</span>
                </>
              ) : (
                <span>🔄 Actualizar escrutinio</span>
              )}
            </button>

            {/* Botón de Ajustes (URL JSON externa) */}
            <button
              type="button"
              onClick={openSettingsModal}
              title={
                customJsonUrl
                  ? 'Ajustes de fuente de datos (URL JSON externa activa)'
                  : 'Ajustes de fuente de datos (Fuente oficial RTVE 29N activa)'
              }
              aria-label="Ajustes de fuente de datos"
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-colors cursor-pointer text-base"
            >
              <span>⚙️</span>
              {customJsonUrl && (
                <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Barra secundaria: Escenarios editables + Contador global de escaños */}
      <div className="bg-slate-100 border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Escenario rápido:
            </span>
            {(
              [
                { key: 'simulacion', label: 'Simulación Base' },
                { key: 'referencia2023', label: 'Referencia 2023' },
                { key: 'blanco', label: 'En blanco (0)' },
              ] as const
            ).map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  currentPreset === key
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-white text-slate-700 hover:bg-slate-200/80 border border-slate-200/80'
                }`}
              >
                {label}
              </button>
            ))}
            {liveSourceLabel && (
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                · Fuente: <strong className="text-slate-700">{liveSourceLabel}</strong>
              </span>
            )}
          </div>

          {/* Contador global de escaños asignados en el Congreso */}
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md font-medium bg-white border border-slate-200 shadow-2xs shrink-0 self-start md:self-auto">
            <span className="text-slate-500">Asignados:</span>
            <span className={`font-bold tabular-nums ${isOverflow ? 'text-red-600' : 'text-slate-900'}`}>
              {totalAssigned}
            </span>
            <span className="text-slate-400">/ 350</span>
            <span
              className={`border-l border-slate-200 pl-2 tabular-nums ${
                isOverflow ? 'text-red-600 font-bold' : 'text-slate-500'
              }`}
            >
              {isOverflow ? `(+${totalAssigned - TOTAL_CONGRESS_SEATS} exceso)` : `(${unassigned} sin asignar)`}
            </span>
          </div>
        </div>
      </div>

      {/* Aviso de error en actualización en directo */}
      {liveError && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl flex items-center justify-between gap-3 shadow-xs text-xs sm:text-sm"
          >
            <div className="flex items-center gap-2.5">
              <svg className="w-5 h-5 text-red-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>
                <strong>Error al consultar el escrutinio:</strong> {liveError}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setLiveError(null)}
              aria-label="Cerrar error"
              className="text-red-600 hover:text-red-900 p-1 rounded-lg hover:bg-red-100 transition-colors shrink-0 cursor-pointer"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Fuentes consultadas */}
      {groundingSources.length > 0 && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 mt-3">
          <div className="bg-white border border-slate-200/80 rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="font-bold text-slate-700">Fuente oficial consultada:</span>
            {groundingSources.map((src, i) => (
              <a
                key={`${src.uri}-${i}`}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-700 hover:underline truncate max-w-[220px]"
                title={src.title || src.uri}
              >
                {src.title || src.uri}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* Alerta de exceso de escaños (>350) */}
      {isOverflow && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 mt-4">
          <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl flex items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5 text-sm">
              <svg className="w-5 h-5 text-red-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span>
                <strong>Atención:</strong> La suma total de escaños asignados a los partidos es de{' '}
                <strong className="tabular-nums">{totalAssigned}</strong> escaños, superando el límite constitucional de{' '}
                <strong>350 diputados</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={normalizeTo350}
              className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg transition-colors shrink-0 cursor-pointer"
            >
              Ajustar proporcionalmente
            </button>
          </div>
        </div>
      )}

      {/* Contenido Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* SECCIÓN 1: PACTÓMETRO SUPERIOR Y HEMICICLO INTERACTIVO */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Columna Izquierda (7 cols): Barra de Pactómetro + Hemiciclo SVG */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 flex flex-col justify-between">
            <div>
              {/* Encabezado y Marcador Numérico */}
              <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Pacto Activo Seleccionado
                  </span>
                  <div className="flex items-baseline gap-2.5 mt-1">
                    <span
                      className={`text-4xl sm:text-5xl font-black tracking-tight tabular-nums ${
                        hasAbsoluteMajority ? 'text-emerald-600' : 'text-slate-900'
                      }`}
                    >
                      {pactSeats}
                    </span>
                    <span className="text-base sm:text-lg font-semibold text-slate-400 tabular-nums">
                      / 176 mayoría
                    </span>
                  </div>
                </div>

                {/* Insignia de Estado de Mayoría */}
                <div
                  className={`px-3.5 py-2 rounded-xl border text-right transition-all ${
                    hasAbsoluteMajority
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800 shadow-xs animate-majority'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold uppercase tracking-wide">
                    {hasAbsoluteMajority ? '¡Mayoría absoluta alcanzada!' : 'Sin mayoría absoluta'}
                  </div>
                  <div className="text-sm font-semibold tabular-nums mt-0.5">
                    {hasAbsoluteMajority
                      ? pactDiff === 0
                        ? 'Justo en el límite (176)'
                        : `Supera por +${pactDiff} escaño${pactDiff > 1 ? 's' : ''}`
                      : `Faltan ${ABSOLUTE_MAJORITY - pactSeats} escaño${ABSOLUTE_MAJORITY - pactSeats > 1 ? 's' : ''}`}
                  </div>
                </div>
              </div>

              {/* Barra Horizontal Tipo Pactómetro TV */}
              <div className="relative pt-6 pb-2">
                {/* Marcador superior de 176 */}
                <div className="absolute top-0 left-[50.28%] -translate-x-1/2 flex flex-col items-center z-10">
                  <span className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-bold tracking-tight shadow-xs tabular-nums">
                    176 Mayoría
                  </span>
                  <div className="w-0.5 h-2.5 bg-slate-900" />
                </div>

                {/* Contenedor de la barra segmentada */}
                <div className="w-full h-8 bg-slate-100 rounded-xl overflow-hidden flex border border-slate-200/80 relative shadow-inner">
                  {selectedWithSeats.map((party) => {
                    const widthPct = Math.min(100, (party.seats / TOTAL_CONGRESS_SEATS) * 100);
                    return (
                      <div
                        key={party.id}
                        style={{ width: `${widthPct}%`, backgroundColor: party.color }}
                        className="h-full flex items-center justify-center text-white text-[11px] font-bold overflow-hidden transition-all duration-300 border-r border-white/25 last:border-r-0 select-none"
                        title={`${party.shortName}: ${party.seats} escaños`}
                      >
                        {party.seats >= 14
                          ? `${party.shortName} (${party.seats})`
                          : party.seats >= 6
                          ? party.seats
                          : ''}
                      </div>
                    );
                  })}
                </div>

                {/* Línea vertical divisoria exacta en 176/350 (50.285%) */}
                <div className="absolute top-6 bottom-2 left-[50.28%] w-0.5 bg-slate-900/80 z-10 pointer-events-none" />

                {/* Escala inferior */}
                <div className="flex justify-between text-[11px] font-medium text-slate-400 mt-1.5 tabular-nums">
                  <span>0</span>
                  <span>88</span>
                  <span className="text-slate-700 font-bold">176</span>
                  <span>263</span>
                  <span>350</span>
                </div>
              </div>
            </div>

            {/* Gráfico Semicircular SVG del Hemiciclo (350 escaños) */}
            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-col items-center">
              <div className="w-full flex items-center justify-between mb-1">
                <span className="text-xs font-semibold text-slate-500">
                  Distribución visual en el Hemiciclo (350 diputados)
                </span>
                <span className="text-xs text-slate-400">{hoverInfo}</span>
              </div>

              <div className="w-full max-w-xl mx-auto relative">
                <svg viewBox="0 0 600 325" className="w-full h-auto overflow-visible select-none">
                  {HEMICYCLE_POSITIONS.map((pos, idx) => {
                    const isFilled = idx < hemicycleData.colors.length;
                    const fill = isFilled ? hemicycleData.colors[idx] : '#e2e8f0';
                    const label = isFilled
                      ? hemicycleData.labels[idx]
                      : `Escaño #${idx + 1} (No incluido en el pacto)`;
                    return (
                      <circle
                        key={idx}
                        cx={pos.x.toFixed(1)}
                        cy={pos.y.toFixed(1)}
                        r="5.6"
                        fill={fill}
                        className="hemicycle-seat cursor-pointer"
                        onMouseEnter={() => setHoverInfo(label)}
                        onMouseLeave={() => setHoverInfo('Pasa el cursor sobre un escaño')}
                      />
                    );
                  })}

                  {/* Línea vertical divisoria de Mayoría Absoluta (176 escaños) */}
                  <line x1="300" y1="15" x2="300" y2="298" stroke="#0f172a" strokeWidth="2" strokeDasharray="5,4" />
                  <rect x="256" y="2" width="88" height="20" rx="6" fill="#0f172a" />
                  <text
                    x="300"
                    y="15"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="Inter, sans-serif"
                  >
                    176 MAYORÍA
                  </text>

                  {/* Texto central inferior dentro del arco del hemiciclo */}
                  <text
                    x="300"
                    y="256"
                    textAnchor="middle"
                    fill={hasAbsoluteMajority ? '#059669' : '#0f172a'}
                    fontSize="34"
                    fontWeight="900"
                    fontFamily="Inter, sans-serif"
                  >
                    {pactSeats}
                  </text>
                  <text
                    x="300"
                    y="276"
                    textAnchor="middle"
                    fill="#64748b"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="Inter, sans-serif"
                  >
                    ESCAÑOS SUMADOS
                  </text>
                </svg>
              </div>

              {/* Leyenda rápida del hemiciclo */}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 mt-2 text-xs text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-slate-800 inline-block" />
                  <span>Partidos en el pacto (coloreados)</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full bg-slate-200 inline-block" />
                  <span>Oposición / No seleccionados</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-4 border-t-2 border-dashed border-slate-900 inline-block" />
                  <span>Umbral 176 escaños</span>
                </div>
              </div>
            </div>
          </div>

          {/* Columna Derecha (5 cols): Tabla Resumen del Pacto y Acciones Rápidas */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Desglose de la Coalición</h2>
                  <p className="text-xs text-slate-500">Partidos sumados actualmente en el pactómetro</p>
                </div>
                <button
                  type="button"
                  onClick={clearPactSelection}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg border border-slate-200 transition-colors cursor-pointer"
                >
                  Limpiar pacto
                </button>
              </div>

              {/* Combinaciones Rápidas (Presets de Pacto) */}
              <div className="py-3 border-b border-slate-100">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                  Combinaciones rápidas para probar:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => selectQuickCombination('progresista')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/80 transition-colors cursor-pointer"
                  >
                    Bloque Progresista / Plurinacional
                  </button>
                  <button
                    type="button"
                    onClick={() => selectQuickCombination('conservador')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200/80 transition-colors cursor-pointer"
                  >
                    Bloque Conservador / Derechas
                  </button>
                  <button
                    type="button"
                    onClick={() => selectQuickCombination('gran_coalicion')}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-colors cursor-pointer"
                  >
                    PP + PSOE
                  </button>
                </div>
              </div>

              {/* Tabla Resumen del Pacto */}
              <div className="mt-3 overflow-x-auto max-h-[300px] overflow-y-auto pr-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="py-2">Formación</th>
                      <th className="py-2 text-right">Escaños</th>
                      <th className="py-2 text-right">% Cong.</th>
                      <th className="py-2 text-right">% Pacto</th>
                      <th className="py-2 text-center w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {selectedParties.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                          Ningún partido seleccionado todavía.
                          <br />
                          Haz clic en las tarjetas inferiores para empezar a sumar pactos.
                        </td>
                      </tr>
                    ) : (
                      selectedParties.map((party) => {
                        const pctCongress = ((party.seats / TOTAL_CONGRESS_SEATS) * 100).toFixed(1);
                        const pctPact = pactSeats > 0 ? ((party.seats / pactSeats) * 100).toFixed(1) : '0.0';
                        return (
                          <tr key={party.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 pr-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-3 h-3 rounded-full shrink-0"
                                  style={{ backgroundColor: party.color }}
                                />
                                <span className="font-bold text-slate-800 text-xs sm:text-sm">
                                  {party.shortName}
                                </span>
                              </div>
                            </td>
                            <td className="py-2.5 text-right font-extrabold text-slate-900 tabular-nums">
                              {party.seats}
                            </td>
                            <td className="py-2.5 text-right text-xs text-slate-500 tabular-nums">
                              {pctCongress}%
                            </td>
                            <td className="py-2.5 text-right text-xs font-semibold text-slate-700 tabular-nums">
                              {pctPact}%
                            </td>
                            <td className="py-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => togglePartySelection(party.id)}
                                title="Quitar del pacto"
                                className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors cursor-pointer"
                              >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Pie de resumen con mayoría simple / absoluta */}
            <div className="mt-4 pt-3 border-t border-slate-200 bg-slate-50/80 rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Total escaños del pacto:</span>
                <span className="font-extrabold text-slate-900 text-sm tabular-nums">
                  {pactSeats} escaños ({((pactSeats / TOTAL_CONGRESS_SEATS) * 100).toFixed(1)}%)
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-medium">Resto del Congreso (Oposición/Abstención):</span>
                <span className="font-semibold text-slate-700 tabular-nums">{restOfCongress} escaños</span>
              </div>
              <div className="flex justify-between items-center pt-1 border-t border-slate-200/70">
                <span className="text-slate-500 font-medium">Escenario de investidura:</span>
                <span className={investitureNoteClass}>{investitureNoteText}</span>
              </div>
            </div>
          </div>
        </section>

        {/* SECCIÓN 2: SELECTOR INTERACTIVO DE PARTIDOS (TARJETAS EDITABLES) */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">Partidos Políticos y Escaños</h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Haz clic en cualquier tarjeta para <strong>sumar o quitar</strong> el partido del pacto. Usa los botones{' '}
                <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-700 font-bold">-</code> /{' '}
                <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-700 font-bold">+</code> o escribe directamente para editar sus escaños.
              </p>
            </div>

            {/* Filtros por bloque orientativo + Botón añadir partido */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-semibold">
                {(
                  [
                    { key: 'ALL', label: 'Todos' },
                    { key: 'Izquierda', label: 'Izquierda' },
                    { key: 'Derecha', label: 'Derecha' },
                    { key: 'Nacionalista/Regionalista', label: 'Nac./Reg.' },
                  ] as const
                ).map(({ key, label }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCurrentFilter(key)}
                    className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                      currentFilter === key
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={openAddPartyModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs transition-colors cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Añadir partido
              </button>
            </div>
          </div>

          {/* Aviso en sección cuando se intenta superar el límite de 350 escaños */}
          {seatLimitWarning && (
            <div
              role="alert"
              className="mt-4 bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-xl flex items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center gap-2.5 text-xs sm:text-sm">
                <svg
                  className="w-5 h-5 text-amber-600 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
                <span>
                  <strong>Límite máximo (350 escaños):</strong> {seatLimitWarning}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSeatLimitWarning(null)}
                aria-label="Cerrar aviso"
                className="text-amber-700 hover:text-amber-900 p-1 rounded-lg hover:bg-amber-100 transition-colors shrink-0 cursor-pointer"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}

          {/* Grid de Tarjetas de Partidos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 mt-5">
            {filteredParties.map((party) => {
              const isSelected = party.selected;
              const blocClass = BLOC_BADGE_CLASSES[party.bloc] ?? 'bg-slate-100 text-slate-700 border-slate-200';
              return (
                <div
                  key={party.id}
                  onClick={() => togglePartySelection(party.id)}
                  style={
                    isSelected
                      ? {
                          borderColor: party.color,
                          boxShadow: `0 4px 14px -2px ${party.color}33`,
                        }
                      : undefined
                  }
                  className={`group relative rounded-2xl border-2 p-4 transition-all cursor-pointer select-none flex flex-col justify-between ${
                    isSelected
                      ? 'bg-white'
                      : 'bg-slate-50/60 border-slate-200/80 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-4 h-4 rounded-md shrink-0 shadow-2xs"
                          style={{ backgroundColor: party.color }}
                        />
                        <div className="truncate">
                          <h3 className="font-extrabold text-slate-900 text-base leading-tight truncate">
                            {party.shortName}
                          </h3>
                          <p className="text-[11px] text-slate-500 truncate mt-0.5" title={party.fullName}>
                            {party.fullName}
                          </p>
                        </div>
                      </div>

                      {/* Checkbox visual */}
                      <div
                        style={
                          isSelected
                            ? { backgroundColor: party.color, borderColor: party.color }
                            : undefined
                        }
                        className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-colors ${
                          isSelected ? 'text-white' : 'border-slate-300 bg-white group-hover:border-slate-400'
                        }`}
                      >
                        {isSelected && (
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>
                    </div>

                    {/* Etiqueta de bloque orientativa */}
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${blocClass}`}>
                        {party.bloc}
                      </span>
                      {!party.isDefault && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeCustomParty(party.id);
                          }}
                          className="text-[11px] text-slate-400 hover:text-red-600 font-medium cursor-pointer"
                        >
                          Eliminar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Controles de edición de escaños */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2"
                  >
                    <span className="text-xs font-semibold text-slate-500">Escaños:</span>

                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
                      <button
                        type="button"
                        onClick={() => adjustSeats(party.id, -1)}
                        className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center shadow-2xs transition-colors active:scale-95 cursor-pointer"
                        aria-label="Restar escaño"
                      >
                        -
                      </button>

                      <input
                        type="number"
                        min={0}
                        max={350}
                        value={party.seats}
                        onChange={(e) => setPartySeats(party.id, e.target.value)}
                        className="w-12 text-center font-black text-base text-slate-900 bg-transparent focus:outline-none tabular-nums"
                        aria-label={`Escaños de ${party.shortName}`}
                      />

                      <button
                        type="button"
                        onClick={() => adjustSeats(party.id, 1)}
                        className="w-7 h-7 rounded-lg bg-white hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center shadow-2xs transition-colors active:scale-95 cursor-pointer"
                        aria-label="Sumar escaño"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* SECCIÓN 3: COMPARADOR DE BLOQUES (BLOQUE A vs BLOQUE B) */}
        <section className="bg-white rounded-2xl border border-slate-200/90 shadow-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-slate-900">Comparador de Bloques (Cara a Cara)</h2>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Gobierno vs. Oposición
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Enfrenta simultáneamente dos alianzas (ej. Izquierdas frente a Derechas) asignando cada partido al{' '}
                <strong>Bloque A</strong>, <strong>Bloque B</strong> o <strong>Abstención / Neutro</strong>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={autoAssignBlocks}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
              >
                Reparto automático (Izq vs Der)
              </button>
              <button
                type="button"
                onClick={resetBlocks}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
              >
                Resetear bloques
              </button>
            </div>
          </div>

          {/* Barra Enfrentada Estilo Noche Electoral */}
          <div className="mt-5">
            <div className="flex items-end justify-between mb-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-rose-600">
                  Bloque A (Izquierdas / Investidura)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-slate-900 tabular-nums">{totalA}</span>
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded ${
                      totalA >= ABSOLUTE_MAJORITY
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {totalA >= ABSOLUTE_MAJORITY
                      ? `¡Mayoría! (+${totalA - ABSOLUTE_MAJORITY})`
                      : `Faltan ${ABSOLUTE_MAJORITY - totalA}`}
                  </span>
                </div>
              </div>

              <div className="text-center hidden sm:block">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Abstención / Sin bloque
                </span>
                <div className="text-lg font-bold text-slate-500 tabular-nums">{totalNeutral}</div>
              </div>

              <div className="text-right">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600">
                  Bloque B (Derechas / Alternativa)
                </span>
                <div className="flex items-baseline justify-end gap-2">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 rounded ${
                      totalB >= ABSOLUTE_MAJORITY
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {totalB >= ABSOLUTE_MAJORITY
                      ? `¡Mayoría! (+${totalB - ABSOLUTE_MAJORITY})`
                      : `Faltan ${ABSOLUTE_MAJORITY - totalB}`}
                  </span>
                  <span className="text-3xl font-black text-slate-900 tabular-nums">{totalB}</span>
                </div>
              </div>
            </div>

            {/* Barra visual enfrentada */}
            <div className="relative pt-4 pb-1">
              <div className="absolute top-0 left-[50.28%] -translate-x-1/2 text-[10px] font-extrabold text-slate-700 bg-slate-200/90 px-1.5 py-0.5 rounded">
                176
              </div>
              <div className="w-full h-7 bg-slate-100 rounded-xl overflow-hidden flex justify-between border border-slate-200 relative">
                {/* Barra Bloque A */}
                <div
                  style={{ width: `${Math.min(100, (totalA / TOTAL_CONGRESS_SEATS) * 100)}%` }}
                  className="h-full flex transition-all duration-300"
                >
                  {blocAParties.map((p) => {
                    const pct = totalA > 0 ? (p.seats / totalA) * 100 : 0;
                    return (
                      <div
                        key={p.id}
                        style={{ width: `${pct}%`, backgroundColor: p.color }}
                        className="h-full border-r border-white/25 last:border-r-0"
                        title={`${p.shortName}: ${p.seats}`}
                      />
                    );
                  })}
                </div>

                {/* Barra Bloque B */}
                <div
                  style={{ width: `${Math.min(100, (totalB / TOTAL_CONGRESS_SEATS) * 100)}%` }}
                  className="h-full flex flex-row-reverse transition-all duration-300"
                >
                  {blocBParties.map((p) => {
                    const pct = totalB > 0 ? (p.seats / totalB) * 100 : 0;
                    return (
                      <div
                        key={p.id}
                        style={{ width: `${pct}%`, backgroundColor: p.color }}
                        className="h-full border-l border-white/25 last:border-l-0"
                        title={`${p.shortName}: ${p.seats}`}
                      />
                    );
                  })}
                </div>

                {/* Línea central 176 */}
                <div className="absolute top-0 bottom-0 left-[50.28%] w-0.5 bg-slate-900 z-10" />
              </div>
            </div>

            {/* Selector rápido de asignación de bloque por partido */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mt-5">
              {parties.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 bg-slate-50/60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: p.color }} />
                    <span className="text-xs font-bold text-slate-800 truncate">{p.shortName}</span>
                    <span className="text-xs font-extrabold text-slate-500 tabular-nums">({p.seats})</span>
                  </div>
                  <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-bold shrink-0">
                    <button
                      type="button"
                      onClick={() => setCompareBloc(p.id, 'A')}
                      className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                        p.compareBloc === 'A'
                          ? 'bg-rose-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Bloque A
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareBloc(p.id, 'N')}
                      className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                        p.compareBloc === 'N'
                          ? 'bg-white text-slate-800 shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Neutro
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareBloc(p.id, 'B')}
                      className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                        p.compareBloc === 'B'
                          ? 'bg-blue-600 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Bloque B
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Pie de página */}
      <footer className="bg-white border-t border-slate-200 mt-10 py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <p>Pactómetro Interactivo del Congreso de los Diputados (350 escaños · Mayoría absoluta en 176).</p>
          <p>Herramienta de simulación aritmética parlamentaria. Los datos mostrados son editables por el usuario.</p>
        </div>
      </footer>

      {/* MODAL PARA AÑADIR NUEVO PARTIDO */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={closeAddPartyModal}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">Añadir otra formación política</h3>
              <button
                type="button"
                onClick={closeAddPartyModal}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleAddParty} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Siglas o nombre corto *
                </label>
                <input
                  ref={shortNameInputRef}
                  type="text"
                  required
                  maxLength={18}
                  value={newShortName}
                  onChange={(e) => setNewShortName(e.target.value)}
                  placeholder="Ej. CC, UPN, Podemos, SALF..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre completo (opcional)
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Ej. Coalición Canaria"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Escaños iniciales{' '}
                    <span className="font-normal text-slate-500 tabular-nums">
                      (libres: {Math.max(0, unassigned)})
                    </span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={350}
                    required
                    value={newSeats}
                    onChange={(e) => {
                      setNewSeats(e.target.value);
                      setModalSeatError(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Color identificativo
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newColor}
                      onChange={(e) => setNewColor(e.target.value)}
                      className="h-9 w-12 rounded cursor-pointer border border-slate-300"
                    />
                    <span className="text-xs text-slate-500">Elige tono</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Etiqueta de bloque orientativa
                </label>
                <select
                  value={newBloc}
                  onChange={(e) => setNewBloc(e.target.value as PartyBloc)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
                >
                  <option value="Izquierda">Izquierda</option>
                  <option value="Derecha">Derecha</option>
                  <option value="Nacionalista/Regionalista">Nacionalista / Regionalista</option>
                </select>
              </div>

              {modalSeatError && (
                <div
                  role="alert"
                  className="bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2.5 rounded-xl text-xs font-medium flex items-start gap-2"
                >
                  <svg
                    className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  <span>{modalSeatError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={closeAddPartyModal}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs cursor-pointer"
                >
                  Añadir al Congreso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE AJUSTES DE FUENTE DE ESCRUTINIO (URL JSON) */}
      {isSettingsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={closeSettingsModal}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  ⚙️ Ajustes de fuente del escrutinio
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Por defecto descarga los datos oficiales en directo de RTVE / Ministerio del Interior (Elecciones 29N). Puedes indicar una URL JSON alternativa si lo deseas.
                </p>
              </div>
              <button
                type="button"
                onClick={closeSettingsModal}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-lg cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  URL JSON personalizada (opcional)
                </label>
                <input
                  type="url"
                  value={draftJsonUrl}
                  onChange={(e) => {
                    setDraftJsonUrl(e.target.value);
                    setSettingsError(null);
                  }}
                  placeholder="Dejar vacío para usar fuente oficial RTVE 29N"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
                />
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Si el servidor externo bloquea CORS, la aplicación reintentará automáticamente mediante{' '}
                  <code className="px-1 py-0.5 bg-slate-100 rounded text-slate-700">allorigins.win</code>.
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 text-[11px] text-slate-600 space-y-1.5">
                <div className="font-bold text-slate-700">Fuente oficial activa por defecto:</div>
                <div className="text-[11px] font-mono break-all text-slate-700 bg-white px-2 py-1.5 rounded-lg border border-slate-200/80">
                  {OFFICIAL_RTVE_URL}
                </div>
              </div>

              {settingsError && (
                <div
                  role="alert"
                  className="bg-amber-50 border border-amber-300 text-amber-900 px-3 py-2 rounded-xl text-xs font-medium"
                >
                  {settingsError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleClearJsonUrl}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  Usar fuente oficial (RTVE 29N)
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={closeSettingsModal}
                    className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white shadow-xs cursor-pointer"
                  >
                    Guardar ajustes
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast / Notificación flotante */}
      <div
        className={`fixed bottom-5 right-5 z-50 transform transition-all duration-300 pointer-events-none ${
          toastVisible ? 'translate-y-0 opacity-100' : 'translate-y-20 opacity-0'
        }`}
      >
        <div className="bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      </div>
    </div>
  );
}
