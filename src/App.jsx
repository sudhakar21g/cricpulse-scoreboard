import React, { useState, useMemo, useEffect } from 'react';
import {
  Trophy,
  RotateCcw,
  RotateCw,
  Play,
  Users,
  Activity,
  FileText,
  BarChart3,
  ListOrdered,
  Printer,
  CheckCircle2,
  Coins,
  ArrowLeftRight,
  ChevronRight,
  ChevronLeft,
  Shield,
  Award,
  Sparkles,
  Volume2,
  VolumeX,
  QrCode,
  ExternalLink,
  X,
  Share2,
  Megaphone,
  Heart,
  Flame,
  Scale,
  Plus,
  Save,
  Search,
  Sliders,
} from 'lucide-react';

// ============================================================================
// ICC FORMATS, QUOTA CALCULATOR & DEFAULT ROSTERS
// ============================================================================
const FORMAT_CARDS = [
  { id: 'T20', title: 'T20', sub: 'T20 International', overs: 20, ballsPerOver: 6, players: 11 },
  { id: 'ODI', title: 'ODI', sub: 'ODI (50 Overs)', overs: 50, ballsPerOver: 6, players: 11 },
  { id: 'T10', title: 'T10', sub: 'T10 League', overs: 10, ballsPerOver: 6, players: 11 },
  { id: 'TEST', title: 'TEST', sub: 'Test Match', overs: 90, ballsPerOver: 6, players: 11 },
  { id: 'CUSTOM', title: 'CUSTOM', sub: 'Custom Tournament', overs: 10, ballsPerOver: 6, players: 11 },
];

const DISMISSAL_OPTIONS = [
  'Caught',
  'Bowled',
  'LBW',
  'Run Out',
  'Stumped',
  'Hit Wicket',
  'Obstructing Field',
  'Hit Ball Twice',
  'Timed Out',
  'Retired Out',
  'Retired Hurt (Not Out)',
];

const DEFAULT_SAVED_TEAMS = {
  'TM1-1001': {
    id: 'TM1-1001',
    name: 'Team 1',
    players: Array.from({ length: 11 }, (_, i) => ({
      jersey: i + 1,
      name: `Player ${i + 1}`,
    })),
  },
  'TM2-2002': {
    id: 'TM2-2002',
    name: 'Team 2',
    players: Array.from({ length: 11 }, (_, i) => ({
      jersey: i + 1,
      name: `User${i + 1}`,
    })),
  },
};

function getBowlingQuotaInfo(overs, isTest = false) {
  if (isTest) {
    return {
      maxPerBowler: 999,
      headline: 'Unlimited Overs / Bowler (Test Match Rules)',
      subtext: 'No per-bowler over cap in Test format.',
    };
  }
  if (overs <= 4) {
    return {
      maxPerBowler: 1,
      headline: `${overs} Over${overs > 1 ? 's' : ''} (≤ 4 Ov): Mandatory different bowler every over (Max 1 over per bowler).`,
      subtext: 'Max 1 Ov / Bowler',
    };
  }
  const maxOv = Math.ceil(overs / 5);
  return {
    maxPerBowler: maxOv,
    headline: `${overs} Overs (${overs >= 10 ? '≥ 10 Ov' : '5–9 Ov'}): ICC Rule ⌈${overs}/5⌉ = Max ${maxOv} overs per bowler.`,
    subtext: `Max ${maxOv} Ov / Bowler`,
  };
}

// ============================================================================
// STANDALONE QR CODE SVG GENERATOR (REED-SOLOMON BYTE MODE)
// ============================================================================
const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
})();

function qrGfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}

function qrRsEncode(data, ecCount) {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(gen.length + 1).fill(0);
    const factor = QR_GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= qrGfMul(gen[j], factor);
    }
    gen = next;
  }
  const res = new Array(data.length + ecCount).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) res[i + j] ^= qrGfMul(gen[j], coef);
    }
  }
  return res.slice(data.length);
}

const QR_VERSIONS_L = [
  null,
  { size: 21, totalData: 19, ecPerBlock: 7, blocks: 1, align: [] },
  { size: 25, totalData: 34, ecPerBlock: 10, blocks: 1, align: [18] },
  { size: 29, totalData: 55, ecPerBlock: 15, blocks: 1, align: [22] },
  { size: 33, totalData: 80, ecPerBlock: 20, blocks: 1, align: [26] },
  { size: 37, totalData: 108, ecPerBlock: 26, blocks: 1, align: [30] },
  { size: 41, totalData: 136, ecPerBlock: 18, blocks: 2, align: [34] },
];

function buildQrMatrix(text) {
  const bytes = Array.from(new TextEncoder().encode(text || 'https://cricpulse-scoreboard.vercel.app'));
  let ver = 1;
  while (ver <= 6 && bytes.length + 2 > QR_VERSIONS_L[ver].totalData) ver++;
  if (ver > 6) {
    ver = 6;
    bytes.length = QR_VERSIONS_L[6].totalData - 2;
  }
  const spec = QR_VERSIONS_L[ver];
  const size = spec.size;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  bytes.forEach((b) => pushBits(b, 8));
  const capBits = spec.totalData * 8;
  pushBits(0, Math.min(4, capBits - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const dataCodewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    dataCodewords.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.totalData) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }
  const blockDataLen = Math.floor(spec.totalData / spec.blocks);
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < spec.blocks; b++) {
    const slice = dataCodewords.slice(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(qrRsEncode(slice, spec.ecPerBlock));
  }
  const finalCodewords = [];
  for (let i = 0; i < blockDataLen; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(ecBlocks[b][i]);
  }
  const modules = Array.from({ length: size }, () => Array(size).fill(null));
  const isFunc = Array.from({ length: size }, () => Array(size).fill(false));
  const setFunc = (r, c, val) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = val ? 1 : 0;
      isFunc[r][c] = true;
    }
  };
  const drawFinder = (top, left) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setFunc(top + r, left + c, inOuter && (onBorder || inCore));
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);
  if (spec.align.length > 0) {
    const centers = [6, ...spec.align];
    for (const cr of centers) {
      for (const cc of centers) {
        if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            setFunc(cr + r, cc + c, Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0));
          }
        }
      }
    }
  }
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8][i]) setFunc(8, i, 0);
    if (!isFunc[i][8]) setFunc(i, 8, 0);
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, 0);
    setFunc(size - 1 - i, 8, 0);
  }
  setFunc(size - 8, 8, 1);

  const bitStream = [];
  finalCodewords.forEach((cw) => {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >>> b) & 1);
  });
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!isFunc[r][c]) {
          const rawBit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
          modules[r][c] = (r + c) % 2 === 0 ? rawBit ^ 1 : rawBit;
        }
      }
    }
    upward = !upward;
  }
  const fmtBits = 0x77c4;
  for (let i = 0; i < 6; i++) {
    const bit = (fmtBits >>> i) & 1;
    modules[8][i] = bit;
    modules[size - 1 - i][8] = bit;
  }
  modules[8][7] = (fmtBits >>> 6) & 1;
  modules[size - 7][8] = (fmtBits >>> 6) & 1;
  modules[8][8] = (fmtBits >>> 7) & 1;
  modules[8][size - 8] = (fmtBits >>> 7) & 1;
  modules[7][8] = (fmtBits >>> 8) & 1;
  modules[8][size - 7] = (fmtBits >>> 8) & 1;
  for (let i = 9; i < 15; i++) {
    const bit = (fmtBits >>> i) & 1;
    modules[14 - i][8] = bit;
    modules[8][size - 15 + i] = bit;
  }
  return modules;
}

function ScannableQrSvg({ value, size = 140 }) {
  const matrix = useMemo(() => buildQrMatrix(value), [value]);
  const count = matrix.length;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${count + 4} ${count + 4}`}
      shapeRendering="crispEdges"
      className="bg-white rounded-xl border border-slate-200 shadow-sm"
    >
      <rect x="-2" y="-2" width={count + 4} height={count + 4} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((cell, c) =>
          cell ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0f172a" /> : null
        )
      )}
    </svg>
  );
}

// ============================================================================
// WEB AUDIO SOUND ENGINE
// ============================================================================
function playCricketSound(type, enabled = true) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notesMap = {
      four: [523.25, 659.25, 783.99],
      six: [523.25, 659.25, 783.99, 1046.5],
      wicket: [320, 140],
      toss: [980, 1480],
      victory: [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5],
    };
    const seq = notesMap[type] || [523.25];
    seq.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type === 'wicket' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.16, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.36);
    });
  } catch {
    // Ignore audio context restriction
  }
}

// ============================================================================
// HELPERS & INITIAL INNINGS BUILDER
// ============================================================================
function formatOvers(legalBalls, ballsPerOver = 6) {
  const completedOvers = Math.floor(legalBalls / ballsPerOver);
  const ballsInOver = legalBalls % ballsPerOver;
  return `${completedOvers}.${ballsInOver}`;
}

function calcRunRate(runs, legalBalls, ballsPerOver = 6) {
  if (legalBalls === 0) return '0.00';
  return ((runs / legalBalls) * ballsPerOver).toFixed(2);
}

function createInningsState({
  battingTeam,
  battingTeamId,
  bowlingTeam,
  bowlingTeamId,
  battingSquad,
  bowlingSquad,
  opener1Idx = 0,
  opener2Idx = 1,
  firstStrikerRole = 'opener1',
  openingBowlerIdx = 0,
}) {
  const strikerIndex = firstStrikerRole === 'opener1' ? opener1Idx : opener2Idx;
  const nonStrikerIndex = firstStrikerRole === 'opener1' ? opener2Idx : opener1Idx;

  const batters = battingSquad.map((p, idx) => {
    const isOpener = idx === opener1Idx || idx === opener2Idx;
    return {
      id: `bat-${idx}`,
      jersey: p.jersey,
      name: p.name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      status: isOpener ? 'not_out' : 'yet_to_bat',
      dismissalText: isOpener ? 'not out' : '',
    };
  });

  const bowlers = bowlingSquad.map((p, idx) => ({
    id: `bowl-${idx}`,
    jersey: p.jersey,
    name: p.name,
    legalBalls: 0,
    maidens: 0,
    runsConceded: 0,
    wickets: 0,
    wides: 0,
    noBalls: 0,
  }));

  return {
    battingTeam,
    battingTeamId,
    bowlingTeam,
    bowlingTeamId,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    batters,
    bowlers,
    strikerIndex,
    nonStrikerIndex,
    currentBowlerIndex: openingBowlerIdx,
    lastOverBowlerIndex: null,
    needNewBowler: false,
    needNewBatter: false,
    partnershipRuns: 0,
    partnershipBalls: 0,
    freeHitNext: false,
    fallOfWickets: [],
    overSummaries: [],
    currentOverRuns: 0,
    currentOverWickets: 0,
    currentOverBalls: [],
    ballByBall: [],
    completed: false,
  };
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  // Navigation Wizard Steps: 1..5 pre-match + 'live'
  // 1: Format & Rules | 2: Teams & Jerseys | 3: Coin Toss | 4: Toss Decision | 5: Strike & Bowl | 'live'
  const [wizardStep, setWizardStep] = useState(1);
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Step 1: Match Format & Rules
  const [selectedFormat, setSelectedFormat] = useState('T10');
  const [totalOvers, setTotalOvers] = useState(10);
  const [ballsPerOver, setBallsPerOver] = useState(6);
  const [playersPerTeam, setPlayersPerTeam] = useState(11);
  const [noBallFreeHit, setNoBallFreeHit] = useState(true);
  const [lastManStands, setLastManStands] = useState(false);

  // Step 2: Team Details & Mandatory Jersey Numbers + Unique Team IDs
  const [savedTeamsDb, setSavedTeamsDb] = useState(() => {
    try {
      const raw = localStorage.getItem('cricpulse_saved_teams_v2');
      return raw ? { ...DEFAULT_SAVED_TEAMS, ...JSON.parse(raw) } : { ...DEFAULT_SAVED_TEAMS };
    } catch {
      return { ...DEFAULT_SAVED_TEAMS };
    }
  });

  const [team1Id, setTeam1Id] = useState('TM1-1001');
  const [team1Name, setTeam1Name] = useState('Team 1');
  const [team1Lookup, setTeam1Lookup] = useState('');
  const [team1Roster, setTeam1Roster] = useState(DEFAULT_SAVED_TEAMS['TM1-1001'].players);

  const [team2Id, setTeam2Id] = useState('TM2-2002');
  const [team2Name, setTeam2Name] = useState('Team 2');
  const [team2Lookup, setTeam2Lookup] = useState('');
  const [team2Roster, setTeam2Roster] = useState(DEFAULT_SAVED_TEAMS['TM2-2002'].players);

  // Sync roster size whenever playersPerTeam changes
  useEffect(() => {
    setTeam1Roster((prev) => {
      if (prev.length === playersPerTeam) return prev;
      if (prev.length > playersPerTeam) return prev.slice(0, playersPerTeam);
      const extra = Array.from({ length: playersPerTeam - prev.length }, (_, i) => ({
        jersey: prev.length + i + 1,
        name: `Player ${prev.length + i + 1}`,
      }));
      return [...prev, ...extra];
    });
    setTeam2Roster((prev) => {
      if (prev.length === playersPerTeam) return prev;
      if (prev.length > playersPerTeam) return prev.slice(0, playersPerTeam);
      const extra = Array.from({ length: playersPerTeam - prev.length }, (_, i) => ({
        jersey: prev.length + i + 1,
        name: `User${prev.length + i + 1}`,
      }));
      return [...prev, ...extra];
    });
  }, [playersPerTeam]);

  // Step 3 & 4: Coin Toss & Decision
  const [callingTeam, setCallingTeam] = useState('team1'); // 'team1' | 'team2'
  const [tossCall, setTossCall] = useState('HEADS'); // 'HEADS' | 'TAILS'
  const [isFlipping, setIsFlipping] = useState(false);
  const [coinResult, setCoinResult] = useState(null);
  const [tossWinnerKey, setTossWinnerKey] = useState('team1'); // 'team1' | 'team2'
  const [tossDecision, setTossDecision] = useState('Bat First'); // 'Bat First' | 'Bowl First'

  // Step 5: Openers, First Strike & Opening Bowler (also reused for 2nd Innings setup!)
  const [setupForInnings, setSetupForInnings] = useState(1); // 1 or 2
  const [opener1Idx, setOpener1Idx] = useState(0);
  const [opener2Idx, setOpener2Idx] = useState(1);
  const [firstStrikerRole, setFirstStrikerRole] = useState('opener1'); // 'opener1' | 'opener2'
  const [openingBowlerIdx, setOpeningBowlerIdx] = useState(0);

  // Live Match State
  const [currentInningsNum, setCurrentInningsNum] = useState(1);
  const [innings1, setInnings1] = useState(null);
  const [innings2, setInnings2] = useState(null);
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // Tabs & Modals
  const [activeTab, setActiveTab] = useState('console'); // 'console' | 'scorecard' | 'charts' | 'commentary'
  const [showWicketModal, setShowWicketModal] = useState(false);
  const [wicketDeliveryType, setWicketDeliveryType] = useState('Legal Ball'); // 'Legal Ball' | 'Wide Ball' | 'No-Ball'
  const [wicketType, setWicketType] = useState('Caught');
  const [wicketWhoOut, setWicketWhoOut] = useState('striker'); // 'striker' | 'nonStriker'
  const [wicketFielder, setWicketFielder] = useState('');
  const [wicketRuns, setWicketRuns] = useState(0);
  const [wicketNextBatterIdx, setWicketNextBatterIdx] = useState('');

  // Champions Victory Celebration Overlay
  const [showChampionsOverlay, setShowChampionsOverlay] = useState(false);
  const [selectedPotmId, setSelectedPotmId] = useState('auto');

  // Official Match Summary & PDF Export Modal
  const [showPdfModal, setShowPdfModal] = useState(false);
  const [pdfTheme, setPdfTheme] = useState('broadcast'); // 'broadcast' | 'emerald' | 'royal'
  const [pdfOptions, setPdfOptions] = useState({
    chart1: true,
    chart2: true,
    chart3: true,
    crrLine: true,
    wicketPins: true,
    runBreakdown: true,
  });

  // Rules / DLS / Quota Modal & Sponsor/UPI Modal
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [manualMatchOutcome, setManualMatchOutcome] = useState(null); // { winner, text } | null
  const [dlsOversInput, setDlsOversInput] = useState(10);
  const [customWinReason, setCustomWinReason] = useState('Match Conceded / Awarded');
  const [sponsorName, setSponsorName] = useState('');
  const [sponsorTagline, setSponsorTagline] = useState('');
  const [upiTipLink, setUpiTipLink] = useState('');
  const [publicShareUrl, setPublicShareUrl] = useState(() =>
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://cricpulse-scoreboard.vercel.app/'
  );
  const [showQrModal, setShowQrModal] = useState(false);

  // Advanced Broadcast Event Animation Banner ('FOUR' | 'SIX' | 'WICKET' | null)
  const [broadcastEvent, setBroadcastEvent] = useState(null);
  const triggerBroadcastBanner = (type, subtitle) => {
    setBroadcastEvent({ type, subtitle, id: Date.now() });
    setTimeout(() => {
      setBroadcastEvent((prev) => (prev && prev.type === type ? null : prev));
    }, 1850);
  };

  // Toast & Broadcast Event Popups
  const [toastMsg, setToastMsg] = useState('');
  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const resetAll = () => {
    setInnings1(null);
    setInnings2(null);
    setManualMatchOutcome(null);
    setSelectedPotmId('auto');
    setUndoStack([]);
    setRedoStack([]);
    setCurrentInningsNum(1);
    setSetupForInnings(1);
    setCoinResult(null);
    setShowChampionsOverlay(false);
    setShowPdfModal(false);
    setShowRulesModal(false);
    setShowQrModal(false);
    setShowWicketModal(false);
    setActiveTab('console');
    setWizardStep(1);
    showToast('Started a fresh match setup');
  };

  const quotaInfo = useMemo(
    () => getBowlingQuotaInfo(totalOvers, selectedFormat === 'TEST'),
    [totalOvers, selectedFormat]
  );

  // ==========================================================================
  // MATCH RESULT, PLAYER OF THE MATCH & CHAMPIONSHIP SUMMARY
  // ==========================================================================
  const matchOutcome = useMemo(() => {
    if (manualMatchOutcome) return manualMatchOutcome;
    if (!innings1 || !innings2 || !innings2.completed) return null;
    if (innings2.runs > innings1.runs) {
      const maxWkts = lastManStands ? innings2.batters.length : innings2.batters.length - 1;
      const wktsLeft = Math.max(1, maxWkts - innings2.wickets);
      return {
        winner: innings2.battingTeam,
        text: `${innings2.battingTeam} won by ${wktsLeft} wicket${wktsLeft !== 1 ? 's' : ''}`,
      };
    }
    if (innings1.runs > innings2.runs) {
      const diff = innings1.runs - innings2.runs;
      return {
        winner: innings1.battingTeam,
        text: `${innings1.battingTeam} won by ${diff} run${diff !== 1 ? 's' : ''}`,
      };
    }
    return { winner: 'Tie', text: 'Match Tied!' };
  }, [manualMatchOutcome, innings1, innings2, lastManStands]);

  const playerOfTheMatch = useMemo(() => {
    const candidates = [];
    const addFromInnings = (inn) => {
      if (!inn) return;
      inn.batters.forEach((b) => {
        const score = b.runs * 1.2 + b.fours * 1.5 + b.sixes * 3 + (b.runs >= 30 ? 10 : 0);
        const line = `${b.runs} (${b.balls}b, ${b.fours}×4, ${b.sixes}×6)`;
        const existing = candidates.find(
          (c) => c.team === inn.battingTeam && c.jersey === b.jersey && c.name === b.name
        );
        if (existing) {
          existing.points += score;
          existing.summary = existing.summary ? `${existing.summary} & ${line}` : line;
        } else {
          candidates.push({
            id: `${inn.battingTeam}-${b.jersey}-${b.name}`,
            name: b.name,
            jersey: b.jersey,
            team: inn.battingTeam,
            points: score,
            summary: line,
          });
        }
      });
      inn.bowlers.forEach((bw) => {
        if (bw.legalBalls === 0 && bw.wickets === 0) return;
        const econ = bw.legalBalls > 0 ? (bw.runsConceded / bw.legalBalls) * ballsPerOver : 0;
        const econBonus = bw.legalBalls >= ballsPerOver && econ <= 6 ? 8 : econ > 12 ? -4 : 0;
        const score = bw.wickets * 22 + bw.maidens * 8 + econBonus;
        const line = `${bw.wickets}/${bw.runsConceded} (${formatOvers(bw.legalBalls, ballsPerOver)} ov)`;
        const existing = candidates.find(
          (c) => c.team === inn.bowlingTeam && c.jersey === bw.jersey && c.name === bw.name
        );
        if (existing) {
          existing.points += score;
          existing.summary = existing.summary ? `${existing.summary} & ${line}` : line;
        } else {
          candidates.push({
            id: `${inn.bowlingTeam}-${bw.jersey}-${bw.name}`,
            name: bw.name,
            jersey: bw.jersey,
            team: inn.bowlingTeam,
            points: score,
            summary: line,
          });
        }
      });
    };

    addFromInnings(innings1);
    addFromInnings(innings2);

    if (candidates.length === 0) return null;
    if (selectedPotmId && selectedPotmId !== 'auto') {
      const picked = candidates.find((c) => c.id === selectedPotmId);
      if (picked) return { ...picked, candidates };
    }
    const sorted = [...candidates].sort((a, b) => b.points - a.points);
    return { ...sorted[0], candidates };
  }, [innings1, innings2, ballsPerOver, selectedPotmId]);

  const scannableQrLink = useMemo(() => {
    const base = (publicShareUrl || 'https://cricpulse-scoreboard.vercel.app/').trim();
    if (!innings1) return base;
    try {
      const urlObj = new URL(base.startsWith('http') ? base : `https://${base}`);
      urlObj.searchParams.set('match', `${team1Name} vs ${team2Name}`);
      urlObj.searchParams.set('inn1', `${innings1.battingTeam} ${innings1.runs}/${innings1.wickets}`);
      if (innings2) {
        urlObj.searchParams.set('inn2', `${innings2.battingTeam} ${innings2.runs}/${innings2.wickets}`);
      }
      if (matchOutcome) {
        urlObj.searchParams.set('result', matchOutcome.text);
      }
      urlObj.searchParams.set('pdf', '1');
      return urlObj.toString();
    } catch {
      return base;
    }
  }, [publicShareUrl, team1Name, team2Name, innings1, innings2, matchOutcome]);

  const innings1Teams = useMemo(() => {
    const t1 = {
      key: 'team1',
      id: team1Id,
      name: team1Name,
      squad: team1Roster,
    };
    const t2 = {
      key: 'team2',
      id: team2Id,
      name: team2Name,
      squad: team2Roster,
    };
    const tossWinner = tossWinnerKey === 'team1' ? t1 : t2;
    const tossLoser = tossWinnerKey === 'team1' ? t2 : t1;
    if (tossDecision === 'Bat First') {
      return { batting: tossWinner, bowling: tossLoser };
    }
    return { batting: tossLoser, bowling: tossWinner };
  }, [team1Id, team1Name, team1Roster, team2Id, team2Name, team2Roster, tossWinnerKey, tossDecision]);

  const activeSetupTeams = useMemo(() => {
    if (setupForInnings === 1) return innings1Teams;
    return {
      batting: innings1Teams.bowling,
      bowling: innings1Teams.batting,
    };
  }, [setupForInnings, innings1Teams]);

  const activeInnings = useMemo(
    () => (currentInningsNum === 1 ? innings1 : innings2),
    [currentInningsNum, innings1, innings2]
  );

  const maxBalls = useMemo(
    () => (selectedFormat === 'TEST' ? 999999 : totalOvers * ballsPerOver),
    [selectedFormat, totalOvers, ballsPerOver]
  );

  const targetScore = useMemo(() => {
    if (!innings1) return null;
    return innings1.runs + 1;
  }, [innings1]);

  const updateCurrentInnings = (updater) => {
    if (currentInningsNum === 1) {
      setInnings1((prev) => (prev ? updater(prev) : prev));
    } else {
      setInnings2((prev) => (prev ? updater(prev) : prev));
    }
  };

  const pushUndoSnapshot = () => {
    if (!activeInnings) return;
    setUndoStack((prev) => [
      ...prev.slice(-29),
      {
        inningsNum: currentInningsNum,
        snapshot: JSON.parse(JSON.stringify(activeInnings)),
      },
    ]);
    setRedoStack([]);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    const currentSnap = activeInnings ? JSON.parse(JSON.stringify(activeInnings)) : null;
    setUndoStack((prev) => prev.slice(0, -1));
    if (currentSnap) {
      setRedoStack((prev) => [...prev, { inningsNum: currentInningsNum, snapshot: currentSnap }]);
    }
    setManualMatchOutcome(null);
    setCurrentInningsNum(last.inningsNum);
    if (last.inningsNum === 1) {
      setInnings1({ ...last.snapshot, completed: false });
    } else {
      setInnings2({ ...last.snapshot, completed: false });
    }
    showToast('Undid last ball');
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const currentSnap = activeInnings ? JSON.parse(JSON.stringify(activeInnings)) : null;
    setRedoStack((prev) => prev.slice(0, -1));
    if (currentSnap) {
      setUndoStack((prev) => [...prev, { inningsNum: currentInningsNum, snapshot: currentSnap }]);
    }
    setCurrentInningsNum(next.inningsNum);
    if (next.inningsNum === 1) {
      setInnings1(next.snapshot);
    } else {
      setInnings2(next.snapshot);
    }
    showToast('Redid ball');
  };

  const handleSaveTeamToDb = (slot) => {
    const id = (slot === 1 ? team1Id : team2Id).trim().toUpperCase();
    const name = (slot === 1 ? team1Name : team2Name).trim();
    const players = slot === 1 ? team1Roster : team2Roster;
    if (!id || !name) {
      showToast('Enter both Team ID and Team Name');
      return;
    }
    const nextDb = {
      ...savedTeamsDb,
      [id]: { id, name, players: players.map((p) => ({ ...p })) },
    };
    setSavedTeamsDb(nextDb);
    try {
      localStorage.setItem('cricpulse_saved_teams_v2', JSON.stringify(nextDb));
    } catch {
      // Ignore storage quota errors
    }
    showToast(`Saved ${name} (${id})`);
  };

  const handleLoadTeamById = (slot) => {
    const queryId = (slot === 1 ? team1Lookup : team2Lookup).trim().toUpperCase();
    if (!queryId) {
      showToast('Enter a Team ID to load');
      return;
    }
    const found = savedTeamsDb[queryId];
    if (!found) {
      showToast(`No saved team found for ID "${queryId}"`);
      return;
    }
    const normalized = Array.from({ length: playersPerTeam }, (_, idx) => {
      const src = found.players[idx];
      return src ? { jersey: Number(src.jersey) || idx + 1, name: String(src.name || `Player ${idx + 1}`) } : { jersey: idx + 1, name: `Player ${idx + 1}` };
    });
    if (slot === 1) {
      setTeam1Id(found.id);
      setTeam1Name(found.name);
      setTeam1Roster(normalized);
    } else {
      setTeam2Id(found.id);
      setTeam2Name(found.name);
      setTeam2Roster(normalized);
    }
    showToast(`Loaded ${found.name} (${found.id})`);
  };

  const handleFlipCoin = () => {
    if (isFlipping) return;
    setIsFlipping(true);
    playCricketSound('toss', soundEnabled);
    setTimeout(() => {
      const outcome = Math.random() < 0.5 ? 'HEADS' : 'TAILS';
      setCoinResult(outcome);
      setIsFlipping(false);
      const callerWon = outcome === tossCall;
      const winnerKey = callerWon ? callingTeam : callingTeam === 'team1' ? 'team2' : 'team1';
      setTossWinnerKey(winnerKey);
    }, 950);
  };

  const openLineupStepForInnings = (innNum) => {
    const safeOp1 = 0;
    const safeOp2 = playersPerTeam > 1 ? 1 : 0;
    setSetupForInnings(innNum);
    setOpener1Idx(safeOp1);
    setOpener2Idx(safeOp2);
    setFirstStrikerRole('opener1');
    setOpeningBowlerIdx(0);
    setWizardStep(5);
  };

  const handleLaunchInnings = () => {
    if (opener1Idx === opener2Idx && playersPerTeam > 1) {
      showToast('Please select two different opening batters');
      return;
    }
    const fresh = createInningsState({
      battingTeam: activeSetupTeams.batting.name,
      battingTeamId: activeSetupTeams.batting.id,
      bowlingTeam: activeSetupTeams.bowling.name,
      bowlingTeamId: activeSetupTeams.bowling.id,
      battingSquad: activeSetupTeams.batting.squad,
      bowlingSquad: activeSetupTeams.bowling.squad,
      opener1Idx,
      opener2Idx,
      firstStrikerRole,
      openingBowlerIdx,
    });
    if (setupForInnings === 1) {
      setInnings1(fresh);
      setInnings2(null);
      setManualMatchOutcome(null);
      setSelectedPotmId('auto');
      setCurrentInningsNum(1);
    } else {
      setInnings2(fresh);
      setCurrentInningsNum(2);
    }
    setUndoStack([]);
    setRedoStack([]);
    setActiveTab('console');
    setWizardStep('live');
  };

  const handleSwapStrike = () => {
    if (!activeInnings || activeInnings.nonStrikerIndex === null) return;
    pushUndoSnapshot();
    updateCurrentInnings((prev) => ({
      ...prev,
      strikerIndex: prev.nonStrikerIndex,
      nonStrikerIndex: prev.strikerIndex,
    }));
  };

  const handlePenaltyRuns = (penRuns = 5) => {
    if (!activeInnings || activeInnings.completed) return;
    pushUndoSnapshot();
    updateCurrentInnings((prev) => {
      const nextRuns = prev.runs + penRuns;
      const chased =
        currentInningsNum === 2 && targetScore !== null && nextRuns >= targetScore;
      if (chased) {
        playCricketSound('victory', soundEnabled);
        setTimeout(() => setShowChampionsOverlay(true), 350);
      }
      return {
        ...prev,
        runs: nextRuns,
        partnershipRuns: prev.partnershipRuns + penRuns,
        extras: {
          ...prev.extras,
          total: prev.extras.total + penRuns,
        },
        completed: chased ? true : prev.completed,
        ballByBall: [
          {
            id: `${Date.now()}-${Math.random()}`,
            overDisplay: formatOvers(prev.legalBalls, ballsPerOver),
            badge: `+${penRuns}`,
            isWicket: false,
            desc: `+${penRuns} Penalty runs awarded to ${prev.battingTeam}`,
          },
          ...prev.ballByBall,
        ],
      };
    });
  };

  const handleSelectIncomingBatter = (nextBatIdx) => {
    if (!activeInnings) return;
    pushUndoSnapshot();
    updateCurrentInnings((prev) => {
      const batters = prev.batters.map((b, idx) =>
        idx === nextBatIdx ? { ...b, status: 'not_out', dismissalText: 'not out' } : b
      );
      const nextStriker = prev.strikerIndex === null ? nextBatIdx : prev.strikerIndex;
      const nextNonStriker =
        prev.strikerIndex !== null && prev.nonStrikerIndex === null
          ? nextBatIdx
          : prev.nonStrikerIndex;
      return {
        ...prev,
        batters,
        strikerIndex: nextStriker,
        nonStrikerIndex: nextNonStriker,
        partnershipRuns: 0,
        partnershipBalls: 0,
        needNewBatter: false,
      };
    });
  };

  const handleSelectNextBowler = (nextBowlIdx) => {
    if (!activeInnings) return;
    pushUndoSnapshot();
    updateCurrentInnings((prev) => ({
      ...prev,
      currentBowlerIndex: nextBowlIdx,
      needNewBowler: false,
      currentOverRuns: 0,
      currentOverWickets: 0,
      currentOverBalls: [],
    }));
  };

  const handleModifyOversLive = (newOversVal) => {
    const parsed = Math.max(1, Math.min(90, Number(newOversVal) || 1));
    setTotalOvers(parsed);
    setDlsOversInput(parsed);
    const updatedQuota = getBowlingQuotaInfo(parsed, selectedFormat === 'TEST');
    showToast(`Match updated to ${parsed} overs (${updatedQuota.subtext})`);
  };

  const handleDeclareMidOverWinner = (winnerName, reasonText) => {
    const outcome = {
      winner: winnerName,
      text: `${winnerName} won (${reasonText})`,
    };
    setManualMatchOutcome(outcome);
    updateCurrentInnings((prev) => ({ ...prev, completed: true }));
    setShowRulesModal(false);
    playCricketSound('victory', soundEnabled);
    setShowChampionsOverlay(true);
  };

  const handleRecordBall = ({
    runsOffBat = 0,
    extraType = null,
    extraRuns = 0,
    isWicket = false,
    dismissalKind = 'Caught',
    fielderName = '',
    outBatterRole = 'striker',
    chosenNextBatterIdx = '',
  }) => {
    if (!activeInnings || activeInnings.completed) return;
    pushUndoSnapshot();

    const wasFreeHit = activeInnings.freeHitNext;
    const isWide = extraType === 'WD';
    const isNoBall = extraType === 'NB';
    const isBye = extraType === 'B';
    const isLegBye = extraType === 'LB';
    const countsAsLegalBall = !isWide && !isNoBall;

    const totalExtraThisBall = isWide
      ? 1 + extraRuns
      : isNoBall
      ? 1 + extraRuns
      : isBye || isLegBye
      ? Math.max(1, extraRuns)
      : 0;

    const totalRunsThisBall = (isWide ? 0 : runsOffBat) + totalExtraThisBall;

    const bowlerCountsWicket =
      isWicket &&
      !isWide &&
      (!isNoBall || wasFreeHit ? !isNoBall : false) &&
      !['Run Out', 'Retired Hurt (Not Out)', 'Retired Out', 'Obstructing Field', 'Timed Out'].includes(
        dismissalKind
      );

    const nextRuns = activeInnings.runs + totalRunsThisBall;
    const nextLegalBalls = countsAsLegalBall
      ? activeInnings.legalBalls + 1
      : activeInnings.legalBalls;
    const nextWickets = isWicket ? activeInnings.wickets + 1 : activeInnings.wickets;

    const batters = activeInnings.batters.map((b) => ({ ...b }));
    const bowlers = activeInnings.bowlers.map((bw) => ({ ...bw }));

    const striker = batters[activeInnings.strikerIndex];
    const nonStriker =
      activeInnings.nonStrikerIndex !== null ? batters[activeInnings.nonStrikerIndex] : null;
    const bowler = bowlers[activeInnings.currentBowlerIndex];

    if (striker && !isWide) {
      if (countsAsLegalBall || isNoBall) {
        striker.balls += 1;
      }
      if (!isBye && !isLegBye) {
        striker.runs += runsOffBat;
        if (runsOffBat === 4) striker.fours += 1;
        if (runsOffBat === 6) striker.sixes += 1;
      }
    }

    if (bowler) {
      if (countsAsLegalBall) bowler.legalBalls += 1;
      const bowlerRuns = totalRunsThisBall - (isBye || isLegBye ? totalExtraThisBall : 0);
      bowler.runsConceded += bowlerRuns;
      if (isWide) bowler.wides += 1;
      if (isNoBall) bowler.noBalls += 1;
      if (bowlerCountsWicket) bowler.wickets += 1;
    }

    const nextExtras = {
      wides: activeInnings.extras.wides + (isWide ? totalExtraThisBall : 0),
      noBalls: activeInnings.extras.noBalls + (isNoBall ? totalExtraThisBall : 0),
      byes: activeInnings.extras.byes + (isBye ? totalExtraThisBall : 0),
      legByes: activeInnings.extras.legByes + (isLegBye ? totalExtraThisBall : 0),
      total: activeInnings.extras.total + totalExtraThisBall,
    };

    let nextStrikerIdx = activeInnings.strikerIndex;
    let nextNonStrikerIdx = activeInnings.nonStrikerIndex;
    let needNewBatter = false;
    const fallOfWickets = [...activeInnings.fallOfWickets];

    if (isWicket) {
      const outIdx =
        outBatterRole === 'nonStriker' && activeInnings.nonStrikerIndex !== null
          ? activeInnings.nonStrikerIndex
          : activeInnings.strikerIndex;
      const outBatter = batters[outIdx];
      if (outBatter) {
        const fielderSuffix = fielderName ? ` c/st ${fielderName}` : '';
        const bowlerSuffix = bowler ? ` b ${bowler.name}` : '';
        outBatter.status =
          dismissalKind === 'Retired Hurt (Not Out)' ? 'retired_hurt' : 'out';
        outBatter.dismissalText =
          dismissalKind === 'Retired Hurt (Not Out)'
            ? 'retired hurt'
            : `${dismissalKind}${fielderSuffix}${bowlerSuffix}`;
      }

      fallOfWickets.push({
        wicketNum: nextWickets,
        score: nextRuns,
        over: formatOvers(nextLegalBalls, ballsPerOver),
        batterName: outBatter?.name || 'Batter',
      });

      const availableNext = batters
        .map((b, idx) => ({ b, idx }))
        .filter(({ b }) => b.status === 'yet_to_bat');

      const chosenNum =
        chosenNextBatterIdx !== '' && chosenNextBatterIdx !== null
          ? Number(chosenNextBatterIdx)
          : null;
      const validChosen =
        chosenNum !== null &&
        batters[chosenNum] &&
        batters[chosenNum].status === 'yet_to_bat'
          ? chosenNum
          : null;

      if (outIdx === nextStrikerIdx) {
        nextStrikerIdx = null;
      } else if (outIdx === nextNonStrikerIdx) {
        nextNonStrikerIdx = null;
      }

      if (validChosen !== null) {
        batters[validChosen].status = 'not_out';
        batters[validChosen].dismissalText = 'not out';
        if (nextStrikerIdx === null) nextStrikerIdx = validChosen;
        else nextNonStrikerIdx = validChosen;
      } else if (availableNext.length > 0 && !(lastManStands && availableNext.length === 1)) {
        needNewBatter = true;
      } else if (lastManStands && availableNext.length === 1) {
        const lmsIdx = availableNext[0].idx;
        batters[lmsIdx].status = 'not_out';
        batters[lmsIdx].dismissalText = 'not out (LMS)';
        if (nextStrikerIdx === null) nextStrikerIdx = lmsIdx;
        else nextNonStrikerIdx = lmsIdx;
      }
    }

    // Rotate strike on odd runs off bat / byes / leg byes
    const rotatableRuns = isWide ? 0 : runsOffBat + (isBye || isLegBye ? totalExtraThisBall : 0);
    if (rotatableRuns % 2 === 1 && nextStrikerIdx !== null && nextNonStrikerIdx !== null) {
      const temp = nextStrikerIdx;
      nextStrikerIdx = nextNonStrikerIdx;
      nextNonStrikerIdx = temp;
    }

    const badge = isWicket
      ? 'W'
      : isWide
      ? `WD${extraRuns > 0 ? `+${extraRuns}` : ''}`
      : isNoBall
      ? `NB${runsOffBat > 0 ? `+${runsOffBat}` : ''}`
      : isBye
      ? `${totalExtraThisBall}B`
      : isLegBye
      ? `${totalExtraThisBall}LB`
      : String(runsOffBat);

    const overPill = {
      badge,
      isWicket,
      isExtra: Boolean(extraType),
    };

    const nextOverBalls = [...activeInnings.currentOverBalls, overPill];
    const nextOverRuns = activeInnings.currentOverRuns + totalRunsThisBall;
    const nextOverWickets = activeInnings.currentOverWickets + (isWicket ? 1 : 0);
    const overSummaries = [...activeInnings.overSummaries];

    let overCompleted = false;
    let needNewBowler = false;
    let lastOverBowlerIndex = activeInnings.lastOverBowlerIndex;

    if (countsAsLegalBall && nextLegalBalls > 0 && nextLegalBalls % ballsPerOver === 0) {
      overCompleted = true;
      const completedOverNum = Math.floor(nextLegalBalls / ballsPerOver);
      if (nextOverRuns === 0 && bowler) {
        bowler.maidens += 1;
      }
      overSummaries.push({
        overNumber: completedOverNum,
        runsInOver: nextOverRuns,
        wicketsInOver: nextOverWickets,
        cumulativeRuns: nextRuns,
        bowlerName: bowler?.name || 'Bowler',
      });
      lastOverBowlerIndex = activeInnings.currentBowlerIndex;

      // End-of-over strike rotation
      if (nextStrikerIdx !== null && nextNonStrikerIdx !== null) {
        const temp = nextStrikerIdx;
        nextStrikerIdx = nextNonStrikerIdx;
        nextNonStrikerIdx = temp;
      }

      if (completedOverNum < totalOvers) {
        needNewBowler = true;
      }
    }

    const allOut = lastManStands
      ? nextWickets >= batters.length
      : nextWickets >= batters.length - 1;
    const oversExhausted = selectedFormat !== 'TEST' && nextLegalBalls >= maxBalls;
    const chasedTarget =
      currentInningsNum === 2 && targetScore !== null && nextRuns >= targetScore;

    const inningsCompleted = Boolean(chasedTarget || allOut || oversExhausted);

    if (inningsCompleted) {
      needNewBowler = false;
      needNewBatter = false;
    }

    const commentaryLine = isWicket
      ? `WICKET! ${batters[outBatterRole === 'nonStriker' ? activeInnings.nonStrikerIndex : activeInnings.strikerIndex]?.name || 'Batter'} (${dismissalKind}) off ${bowler?.name || 'Bowler'}. Score ${nextRuns}/${nextWickets}.`
      : isWide
      ? `Wide ball by ${bowler?.name || 'Bowler'} (+${totalExtraThisBall}). Score ${nextRuns}/${nextWickets}.`
      : isNoBall
      ? `No-Ball by ${bowler?.name || 'Bowler'} (+${totalRunsThisBall}). ${noBallFreeHit ? 'Free Hit next!' : ''}`
      : `${bowler?.name || 'Bowler'} to ${striker?.name || 'Batter'}: ${
          runsOffBat === 6
            ? 'SIX! Massive hit!'
            : runsOffBat === 4
            ? 'FOUR! Boundary!'
            : `${runsOffBat} run${runsOffBat === 1 ? '' : 's'}`
        }`;

    const updatedInnings = {
      ...activeInnings,
      runs: nextRuns,
      wickets: nextWickets,
      legalBalls: nextLegalBalls,
      extras: nextExtras,
      batters,
      bowlers,
      strikerIndex: nextStrikerIdx,
      nonStrikerIndex: nextNonStrikerIdx,
      lastOverBowlerIndex,
      needNewBowler,
      needNewBatter,
      partnershipRuns: isWicket ? 0 : activeInnings.partnershipRuns + (isWide || isNoBall ? totalExtraThisBall : totalRunsThisBall),
      partnershipBalls: isWicket ? 0 : activeInnings.partnershipBalls + (countsAsLegalBall ? 1 : 0),
      freeHitNext: noBallFreeHit ? isNoBall : false,
      fallOfWickets,
      overSummaries,
      currentOverRuns: overCompleted ? 0 : nextOverRuns,
      currentOverWickets: overCompleted ? 0 : nextOverWickets,
      currentOverBalls: overCompleted ? [] : nextOverBalls,
      ballByBall: [
        {
          id: `${Date.now()}-${Math.random()}`,
          overDisplay: formatOvers(activeInnings.legalBalls, ballsPerOver),
          badge,
          isWicket,
          desc: commentaryLine,
        },
        ...activeInnings.ballByBall,
      ],
      completed: inningsCompleted,
    };

    if (currentInningsNum === 1) {
      setInnings1(updatedInnings);
    } else {
      setInnings2(updatedInnings);
    }

    if (isWicket) {
      playCricketSound('wicket', soundEnabled);
      triggerBroadcastBanner('WICKET', `${dismissalKind} • ${nextRuns}/${nextWickets}`);
    } else if (!isWide && runsOffBat === 6) {
      playCricketSound('six', soundEnabled);
      triggerBroadcastBanner('SIX', `${striker?.name || 'Batter'} • ${nextRuns}/${nextWickets}`);
    } else if (!isWide && runsOffBat === 4) {
      playCricketSound('four', soundEnabled);
      triggerBroadcastBanner('FOUR', `${striker?.name || 'Batter'} • ${nextRuns}/${nextWickets}`);
    }

    if (currentInningsNum === 2 && inningsCompleted) {
      playCricketSound('victory', soundEnabled);
      setTimeout(() => setShowChampionsOverlay(true), 450);
    }
  };

  // ==========================================================================
  // ANALYTICS CHARTS COMPONENT (USED IN BOTH LIVE TAB & PDF EXPORT MODAL)
  // ==========================================================================
  const renderAnalyticsCharts = (isLightPdf = false) => {
    const overs1 = innings1?.overSummaries || [];
    const overs2 = innings2?.overSummaries || [];
    const maxOverRuns = Math.max(12, ...overs1.map((o) => o.runsInOver), ...overs2.map((o) => o.runsInOver));
    const maxCumRuns = Math.max(20, innings1?.runs || 0, innings2?.runs || 0);
    const chartOvers = Math.max(totalOvers, overs1.length, overs2.length, 1);

    const buildPieStats = (inn) => {
      if (!inn) return { singles: 0, fours: 0, sixes: 0, extras: 0 };
      let fours = 0;
      let sixes = 0;
      let singles = 0;
      inn.batters.forEach((b) => {
        fours += b.fours * 4;
        sixes += b.sixes * 6;
        singles += Math.max(0, b.runs - (b.fours * 4 + b.sixes * 6));
      });
      return { singles, fours, sixes, extras: inn.extras.total };
    };

    const p1 = buildPieStats(innings1);
    const p2 = buildPieStats(innings2);

    const cardCls = isLightPdf
      ? 'bg-white border border-slate-200 rounded-xl p-4 text-slate-900'
      : 'bg-[#101827] border border-slate-800 rounded-2xl p-5 text-white';

    const subTextCls = isLightPdf ? 'text-slate-500' : 'text-slate-400';

    const renderSingleManhattan = (inn, oversArr, barColor, labelTag) => {
      if (!inn) return null;
      const pStats = buildPieStats(inn);
      return (
        <div className={cardCls}>
          <div className="flex items-center justify-between mb-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 block">
                {labelTag}
              </span>
              <h4 className="text-sm font-black">
                {inn.battingTeam} — Over-by-Over Runs
              </h4>
            </div>
            <span className={`text-xs font-bold ${subTextCls}`}>
              {inn.runs}/{inn.wickets} ({formatOvers(inn.legalBalls, ballsPerOver)} Ov • CRR{' '}
              {calcRunRate(inn.runs, inn.legalBalls, ballsPerOver)})
            </span>
          </div>

          <svg viewBox="0 0 360 140" className="w-full h-36">
            {[0, 0.5, 1].map((t, i) => {
              const y = 115 - t * 90;
              return (
                <g key={i}>
                  <line
                    x1="28"
                    y1={y}
                    x2="345"
                    y2={y}
                    stroke={isLightPdf ? '#e2e8f0' : '#1e293b'}
                    strokeDasharray="3 3"
                  />
                  <text x="22" y={y + 3} textAnchor="end" fontSize="9" fill="#64748b">
                    {Math.round(t * maxOverRuns)}
                  </text>
                </g>
              );
            })}
            {Array.from({ length: chartOvers }).map((_, idx) => {
              const ovNum = idx + 1;
              const slotW = 310 / chartOvers;
              const barW = Math.min(22, slotW * 0.55);
              const x = 32 + idx * slotW + (slotW - barW) / 2;
              const found = oversArr.find((o) => o.overNumber === ovNum);
              const h = found ? (found.runsInOver / maxOverRuns) * 90 : 0;
              return (
                <g key={ovNum}>
                  {found && (
                    <>
                      <rect
                        x={x}
                        y={115 - h}
                        width={barW}
                        height={Math.max(3, h)}
                        rx="3"
                        fill={barColor}
                      />
                      <text
                        x={x + barW / 2}
                        y={110 - h}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="bold"
                        fill={isLightPdf ? '#0f172a' : '#f8fafc'}
                      >
                        {found.runsInOver}
                      </text>
                      {pdfOptions.wicketPins && found.wicketsInOver > 0 && (
                        <circle cx={x + barW / 2} cy={98 - h} r="4.5" fill="#f43f5e" />
                      )}
                    </>
                  )}
                  <text x={x + barW / 2} y="130" textAnchor="middle" fontSize="9" fill="#64748b">
                    {ovNum}
                  </text>
                </g>
              );
            })}
          </svg>

          {pdfOptions.runBreakdown && (
            <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-slate-200/20 text-center text-[11px]">
              <div className={isLightPdf ? 'bg-slate-50 rounded-lg p-1.5' : 'bg-slate-900 rounded-lg p-1.5'}>
                <span className={subTextCls}>1s/2s/3s</span>
                <div className="font-black">{pStats.singles}</div>
              </div>
              <div className={isLightPdf ? 'bg-slate-50 rounded-lg p-1.5' : 'bg-slate-900 rounded-lg p-1.5'}>
                <span className={subTextCls}>4s Runs</span>
                <div className="font-black text-emerald-500">{pStats.fours}</div>
              </div>
              <div className={isLightPdf ? 'bg-slate-50 rounded-lg p-1.5' : 'bg-slate-900 rounded-lg p-1.5'}>
                <span className={subTextCls}>6s Runs</span>
                <div className="font-black text-purple-500">{pStats.sixes}</div>
              </div>
              <div className={isLightPdf ? 'bg-slate-50 rounded-lg p-1.5' : 'bg-slate-900 rounded-lg p-1.5'}>
                <span className={subTextCls}>Extras</span>
                <div className="font-black text-amber-500">{pStats.extras}</div>
              </div>
            </div>
          )}
        </div>
      );
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(!isLightPdf || pdfOptions.chart1) &&
            renderSingleManhattan(innings1, overs1, '#8b5cf6', 'CHART 1 • 1ST INNINGS MANHATTAN')}
          {(!isLightPdf || pdfOptions.chart2) &&
            renderSingleManhattan(innings2, overs2, '#10b981', 'CHART 2 • 2ND INNINGS MANHATTAN')}
        </div>

        {/* CHART 3: MERGED HEAD-TO-HEAD WORM COMPARISON */}
        {(!isLightPdf || pdfOptions.chart3) && (
          <div className={cardCls}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                  CHART 3 • MERGED HEAD-TO-HEAD WORM COMPARISON
                </span>
                <h4 className="text-sm font-black">
                  Cumulative Run Progression ({innings1?.battingTeam || 'Team 1'} vs{' '}
                  {innings2?.battingTeam || 'Team 2'})
                </h4>
              </div>
              <div className="flex items-center gap-4 text-xs font-bold">
                {innings1 && (
                  <span className="flex items-center gap-1.5 text-purple-400">
                    <span className="w-3 h-1 bg-purple-500 inline-block rounded" />
                    {innings1.battingTeam}
                  </span>
                )}
                {innings2 && (
                  <span className="flex items-center gap-1.5 text-emerald-400">
                    <span className="w-3 h-1 bg-emerald-500 inline-block rounded" />
                    {innings2.battingTeam}
                  </span>
                )}
              </div>
            </div>

            <svg viewBox="0 0 640 165" className="w-full h-44">
              {[0, 0.5, 1].map((t, i) => {
                const y = 135 - t * 110;
                return (
                  <g key={i}>
                    <line
                      x1="36"
                      y1={y}
                      x2="620"
                      y2={y}
                      stroke={isLightPdf ? '#e2e8f0' : '#1e293b'}
                      strokeDasharray="3 3"
                    />
                    <text x="28" y={y + 3} textAnchor="end" fontSize="9" fill="#64748b">
                      {Math.round(t * maxCumRuns)}
                    </text>
                  </g>
                );
              })}

              {Array.from({ length: chartOvers + 1 }).map((_, idx) => {
                const x = 40 + (idx / chartOvers) * 575;
                return (
                  <text key={idx} x={x} y="152" textAnchor="middle" fontSize="9" fill="#64748b">
                    {idx}
                  </text>
                );
              })}

              {overs1.length > 0 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth="3"
                    points={[
                      '40,135',
                      ...overs1.map((o) => {
                        const x = 40 + (o.overNumber / chartOvers) * 575;
                        const y = 135 - (o.cumulativeRuns / maxCumRuns) * 110;
                        return `${x},${y}`;
                      }),
                    ].join(' ')}
                  />
                  {overs1.map((o) => {
                    const x = 40 + (o.overNumber / chartOvers) * 575;
                    const y = 135 - (o.cumulativeRuns / maxCumRuns) * 110;
                    return (
                      <circle
                        key={`w1-${o.overNumber}`}
                        cx={x}
                        cy={y}
                        r={pdfOptions.wicketPins && o.wicketsInOver > 0 ? 5 : 3}
                        fill={pdfOptions.wicketPins && o.wicketsInOver > 0 ? '#f43f5e' : '#8b5cf6'}
                      />
                    );
                  })}
                </>
              )}

              {overs2.length > 0 && (
                <>
                  <polyline
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="3"
                    points={[
                      '40,135',
                      ...overs2.map((o) => {
                        const x = 40 + (o.overNumber / chartOvers) * 575;
                        const y = 135 - (o.cumulativeRuns / maxCumRuns) * 110;
                        return `${x},${y}`;
                      }),
                    ].join(' ')}
                  />
                  {overs2.map((o) => {
                    const x = 40 + (o.overNumber / chartOvers) * 575;
                    const y = 135 - (o.cumulativeRuns / maxCumRuns) * 110;
                    return (
                      <circle
                        key={`w2-${o.overNumber}`}
                        cx={x}
                        cy={y}
                        r={pdfOptions.wicketPins && o.wicketsInOver > 0 ? 5 : 3}
                        fill={pdfOptions.wicketPins && o.wicketsInOver > 0 ? '#f43f5e' : '#10b981'}
                      />
                    );
                  })}
                </>
              )}
            </svg>
          </div>
        )}
      </div>
    );
  };

  // ==========================================================================
  // SCORECARD TABLE RENDERER (DARK UI OR LIGHT PDF)
  // ==========================================================================
  const renderScorecardBlock = (inn, label, isLightPdf = false) => {
    if (!inn) return null;
    const activeBatters = inn.batters.filter((b) => b.status !== 'yet_to_bat' || b.balls > 0);
    const activeBowlers = inn.bowlers.filter(
      (bw) => bw.legalBalls > 0 || bw.wides > 0 || bw.noBalls > 0
    );

    if (isLightPdf) {
      return (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white text-slate-900 mb-4">
          <div className="bg-slate-900 text-white px-4 py-2.5 flex items-center justify-between">
            <span className="font-black text-sm">
              {label}: {inn.battingTeam}
            </span>
            <span className="font-black text-sm tabular-nums">
              {inn.runs}/{inn.wickets} ({formatOvers(inn.legalBalls, ballsPerOver)} Ov • CRR{' '}
              {calcRunRate(inn.runs, inn.legalBalls, ballsPerOver)})
            </span>
          </div>
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <th className="py-1.5 px-3">BATTER</th>
                <th className="py-1.5 px-3">DISMISSAL</th>
                <th className="py-1.5 px-2 text-right">R</th>
                <th className="py-1.5 px-2 text-right">B</th>
                <th className="py-1.5 px-2 text-right">4S</th>
                <th className="py-1.5 px-2 text-right">6S</th>
                <th className="py-1.5 px-3 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeBatters.map((b) => (
                <tr key={b.id}>
                  <td className="py-1.5 px-3 font-bold">
                    #{b.jersey} {b.name}
                  </td>
                  <td className="py-1.5 px-3 text-slate-500">{b.dismissalText}</td>
                  <td className="py-1.5 px-2 text-right font-black">{b.runs}</td>
                  <td className="py-1.5 px-2 text-right">{b.balls}</td>
                  <td className="py-1.5 px-2 text-right">{b.fours}</td>
                  <td className="py-1.5 px-2 text-right">{b.sixes}</td>
                  <td className="py-1.5 px-3 text-right">
                    {b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="bg-slate-50 px-3 py-1.5 text-[11px] text-slate-600 border-t border-slate-200 flex justify-between">
            <span>
              Extras: {inn.extras.total} (w {inn.extras.wides}, nb {inn.extras.noBalls}, b{' '}
              {inn.extras.byes}, lb {inn.extras.legByes})
            </span>
            {inn.fallOfWickets.length > 0 && (
              <span>
                FOW: {inn.fallOfWickets.map((f) => `${f.wicketNum}-${f.score} (${f.over})`).join(', ')}
              </span>
            )}
          </div>
          <table className="w-full text-xs text-left border-collapse border-t border-slate-200">
            <thead>
              <tr className="bg-slate-100 text-slate-600 border-b border-slate-200">
                <th className="py-1.5 px-3">BOWLER ({inn.bowlingTeam})</th>
                <th className="py-1.5 px-2 text-right">O</th>
                <th className="py-1.5 px-2 text-right">M</th>
                <th className="py-1.5 px-2 text-right">R</th>
                <th className="py-1.5 px-2 text-right">W</th>
                <th className="py-1.5 px-3 text-right">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeBowlers.map((bw) => (
                <tr key={bw.id}>
                  <td className="py-1.5 px-3 font-bold">
                    #{bw.jersey} {bw.name}
                  </td>
                  <td className="py-1.5 px-2 text-right">
                    {formatOvers(bw.legalBalls, ballsPerOver)}
                  </td>
                  <td className="py-1.5 px-2 text-right">{bw.maidens}</td>
                  <td className="py-1.5 px-2 text-right">{bw.runsConceded}</td>
                  <td className="py-1.5 px-2 text-right font-black">{bw.wickets}</td>
                  <td className="py-1.5 px-3 text-right">
                    {calcRunRate(bw.runsConceded, bw.legalBalls, ballsPerOver)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    return (
      <div className="bg-[#101827] border border-slate-800 rounded-2xl overflow-hidden mb-5">
        <div className="bg-[#0b111e] px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
              {label}
            </span>
            <h3 className="text-base font-black text-white">{inn.battingTeam}</h3>
          </div>
          <div className="text-right">
            <span className="text-xl font-black text-white tabular-nums">
              {inn.runs}/{inn.wickets}
            </span>
            <span className="text-xs text-slate-400 ml-2">
              ({formatOvers(inn.legalBalls, ballsPerOver)} Ov • CRR{' '}
              {calcRunRate(inn.runs, inn.legalBalls, ballsPerOver)})
            </span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="text-slate-400 text-[11px] uppercase border-b border-slate-800 bg-slate-900/50">
                <th className="py-2.5 px-4">Batter</th>
                <th className="py-2.5 px-4">Dismissal</th>
                <th className="py-2.5 px-3 text-right">R</th>
                <th className="py-2.5 px-3 text-right">B</th>
                <th className="py-2.5 px-3 text-right">4s</th>
                <th className="py-2.5 px-3 text-right">6s</th>
                <th className="py-2.5 px-4 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-200">
              {activeBatters.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-4 font-bold">
                    <span className="text-amber-400 mr-1.5">#{b.jersey}</span>
                    {b.name}
                  </td>
                  <td className="py-2.5 px-4 text-xs text-slate-400">{b.dismissalText}</td>
                  <td className="py-2.5 px-3 text-right font-black text-white">{b.runs}</td>
                  <td className="py-2.5 px-3 text-right text-slate-400">{b.balls}</td>
                  <td className="py-2.5 px-3 text-right text-slate-400">{b.fours}</td>
                  <td className="py-2.5 px-3 text-right text-slate-400">{b.sixes}</td>
                  <td className="py-2.5 px-4 text-right text-slate-300">
                    {b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto border-t border-slate-800">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="text-slate-400 text-[11px] uppercase border-b border-slate-800 bg-slate-900/50">
                <th className="py-2.5 px-4">Bowler</th>
                <th className="py-2.5 px-3 text-right">O</th>
                <th className="py-2.5 px-3 text-right">M</th>
                <th className="py-2.5 px-3 text-right">R</th>
                <th className="py-2.5 px-3 text-right">W</th>
                <th className="py-2.5 px-4 text-right">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 text-slate-200">
              {activeBowlers.map((bw) => (
                <tr key={bw.id}>
                  <td className="py-2.5 px-4 font-bold">
                    <span className="text-amber-400 mr-1.5">#{bw.jersey}</span>
                    {bw.name}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatOvers(bw.legalBalls, ballsPerOver)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-slate-400">{bw.maidens}</td>
                  <td className="py-2.5 px-3 text-right">{bw.runsConceded}</td>
                  <td className="py-2.5 px-3 text-right font-black text-emerald-400">
                    {bw.wickets}
                  </td>
                  <td className="py-2.5 px-4 text-right text-slate-300">
                    {calcRunRate(bw.runsConceded, bw.legalBalls, ballsPerOver)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // ==========================================================================
  // MAIN RENDER
  // ==========================================================================
  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 font-sans pb-16 selection:bg-emerald-500 selection:text-slate-950">
      <style>{`
        @media print {
          @page { margin: 8mm; size: auto; }
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            height: auto !important;
            overflow: visible !important;
          }
          body > #root > div > *:not(.print-pdf-modal) {
            display: none !important;
          }
          .print-pdf-modal {
            position: static !important;
            inset: auto !important;
            display: block !important;
            background: #ffffff !important;
            backdrop-filter: none !important;
            padding: 0 !important;
            margin: 0 !important;
            overflow: visible !important;
          }
          .print-pdf-modal > div {
            max-height: none !important;
            max-width: 100% !important;
            overflow: visible !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .print-pdf-scroll {
            overflow: visible !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          #official-pdf-sheet {
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            padding: 0 !important;
            max-width: 100% !important;
          }
          .no-print { display: none !important; }
        }
        @keyframes flipCoin3D {
          0% { transform: rotateY(0deg) scale(1); }
          50% { transform: rotateY(900deg) scale(1.18); }
          100% { transform: rotateY(1800deg) scale(1); }
        }
        @keyframes confettiDrop {
          0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
          100% { transform: translateY(100vh) rotate(720deg); opacity: 0.2; }
        }
        @keyframes stadiumSlam {
          0% { transform: scale(0.35) translateY(30px); opacity: 0; }
          45% { transform: scale(1.08) translateY(-4px); opacity: 1; }
          70% { transform: scale(0.98) translateY(0); opacity: 1; }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        @keyframes shockwaveRing {
          0% { transform: scale(0.4); opacity: 0.9; }
          100% { transform: scale(2.4); opacity: 0; }
        }
        @keyframes trophyFloat {
          0%, 100% { transform: translateY(0px) rotate(-2deg); }
          50% { transform: translateY(-8px) rotate(2deg); }
        }
        .animate-coin-flip {
          animation: flipCoin3D 0.95s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .animate-confetti-drop {
          animation: confettiDrop 3s linear infinite;
        }
        .animate-stadium-slam {
          animation: stadiumSlam 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .animate-shockwave {
          animation: shockwaveRing 1.1s ease-out infinite;
        }
        .animate-trophy-float {
          animation: trophyFloat 2.4s ease-in-out infinite;
        }
      `}</style>

      {/* FULL-SCREEN BROADCAST EVENT POPUP (FOUR / SIX / WICKET) */}
      {broadcastEvent && (
        <div className="no-print pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-[2px]">
          <div className="relative flex items-center justify-center">
            <span
              className={`absolute w-52 h-52 rounded-full border-4 animate-shockwave ${
                broadcastEvent.type === 'WICKET'
                  ? 'border-rose-500'
                  : broadcastEvent.type === 'SIX'
                  ? 'border-emerald-400'
                  : 'border-sky-400'
              }`}
            />
            <div
              className={`animate-stadium-slam px-10 py-6 rounded-3xl border-2 shadow-2xl text-center ${
                broadcastEvent.type === 'WICKET'
                  ? 'bg-gradient-to-br from-rose-700 via-rose-600 to-red-900 border-rose-300 text-white'
                  : broadcastEvent.type === 'SIX'
                  ? 'bg-gradient-to-br from-emerald-500 via-teal-500 to-emerald-800 border-emerald-200 text-slate-950'
                  : 'bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-900 border-sky-200 text-white'
              }`}
            >
              <div className="text-4xl sm:text-6xl font-black tracking-tighter uppercase drop-shadow">
                {broadcastEvent.type === 'WICKET'
                  ? 'WICKET!'
                  : broadcastEvent.type === 'SIX'
                  ? 'SIX! 6'
                  : 'FOUR! 4'}
              </div>
              <div className="text-xs sm:text-sm font-black uppercase tracking-wider mt-1 opacity-90">
                {broadcastEvent.subtitle}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TOAST MESSAGE */}
      {toastMsg && (
        <div className="no-print fixed bottom-5 right-5 z-50 bg-slate-900 border border-emerald-500/40 text-white px-4 py-3 rounded-xl shadow-2xl text-xs sm:text-sm font-bold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-emerald-400" />
          {toastMsg}
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 1: SELECT MATCH FORMAT & RULES                                  */}
      {/* ==================================================================== */}
      {wizardStep === 1 && (
        <div className="max-w-4xl mx-auto px-4 pt-10">
          <div className="text-center mb-8">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Select Match Format & Rules
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1.5">
              Official ICC rules are locked for T20, ODI, T10 & Test. Choose Custom Tournament to customize overs & quotas.
            </p>
          </div>

          <div className="bg-[#0e1525] border border-slate-800/90 rounded-3xl p-6 sm:p-8 shadow-2xl">
            {/* 5 Format Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {FORMAT_CARDS.map((card) => {
                const active = selectedFormat === card.id;
                return (
                  <button
                    key={card.id}
                    onClick={() => {
                      setSelectedFormat(card.id);
                      setTotalOvers(card.overs);
                      setBallsPerOver(card.ballsPerOver);
                      setPlayersPerTeam(card.players);
                    }}
                    className={`p-4 rounded-2xl border text-center transition cursor-pointer ${
                      active
                        ? 'bg-[#122536] border-sky-400 shadow-lg shadow-sky-500/10'
                        : 'bg-[#090e1a] border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-lg font-black text-white">{card.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{card.sub}</div>
                  </button>
                );
              })}
            </div>

            {/* Overs, Balls/Over, Players/Team */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Total Overs {selectedFormat === 'CUSTOM' ? '(Custom)' : '(Fixed)'}
                </label>
                <input
                  type="number"
                  min="1"
                  max="90"
                  disabled={selectedFormat !== 'CUSTOM'}
                  value={totalOvers}
                  onChange={(e) => setTotalOvers(Math.max(1, Math.min(90, Number(e.target.value) || 1)))}
                  className={`w-full px-4 py-3 rounded-xl border text-sm font-black ${
                    selectedFormat === 'CUSTOM'
                      ? 'bg-[#090e1a] border-sky-500/60 text-white focus:outline-none focus:ring-2 focus:ring-sky-400'
                      : 'bg-[#090e1a]/60 border-slate-800 text-slate-300 cursor-not-allowed'
                  }`}
                />
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Balls / Over {selectedFormat === 'CUSTOM' ? '(Custom)' : '(Fixed)'}
                </label>
                <select
                  disabled={selectedFormat !== 'CUSTOM'}
                  value={ballsPerOver}
                  onChange={(e) => setBallsPerOver(Number(e.target.value))}
                  className={`w-full px-4 py-3 rounded-xl border text-sm font-black ${
                    selectedFormat === 'CUSTOM'
                      ? 'bg-[#090e1a] border-slate-700 text-white'
                      : 'bg-[#090e1a]/60 border-slate-800 text-slate-300 cursor-not-allowed'
                  }`}
                >
                  {[4, 5, 6, 8].map((b) => (
                    <option key={b} value={b}>
                      {b} Balls / Over
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Players / Team {selectedFormat === 'CUSTOM' ? '(Custom)' : '(Fixed)'}
                </label>
                <input
                  type="number"
                  min="2"
                  max="15"
                  disabled={selectedFormat !== 'CUSTOM'}
                  value={playersPerTeam}
                  onChange={(e) =>
                    setPlayersPerTeam(Math.max(2, Math.min(15, Number(e.target.value) || 2)))
                  }
                  className={`w-full px-4 py-3 rounded-xl border text-sm font-black ${
                    selectedFormat === 'CUSTOM'
                      ? 'bg-[#090e1a] border-slate-700 text-white'
                      : 'bg-[#090e1a]/60 border-slate-800 text-slate-300 cursor-not-allowed'
                  }`}
                />
              </div>
            </div>

            {/* BOWLING QUOTA RULE BOX */}
            <div className="mt-6 bg-[#090e1a] border border-amber-500/30 rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                  Bowling Quota Rule ({selectedFormat === 'CUSTOM' ? 'Custom Tournament' : `${selectedFormat} League`})
                </span>
                <span className="px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 text-xs font-extrabold">
                  {quotaInfo.subtext}
                </span>
              </div>
              <p className="text-sm font-bold text-white">{quotaInfo.headline}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-3 pt-3 border-t border-slate-800 text-[11px] text-slate-400">
                <div>≤4 Ov = diff bowlers</div>
                <div>5 Ov = any 1 bowler max 2</div>
                <div>6 Ov = any 2 bowlers max 2</div>
                <div>7 Ov = any 3 bowlers max 2</div>
                <div>8 Ov = any 4 bowlers max 2</div>
                <div>9 Ov = any 1 bowler max 3</div>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">
                ≥10 Ov = ICC ⌈Overs/5⌉ rules follow
              </p>
            </div>

            {/* RULE TOGGLES: NO-BALL FREE HIT & LAST MAN STANDS */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5">
              <div className="bg-[#090e1a] border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-white">
                    No-Ball Free Hit {selectedFormat !== 'CUSTOM' ? '(Fixed)' : '(Custom)'}
                  </div>
                  <div className="text-xs text-slate-400">
                    {noBallFreeHit ? 'Enabled for match' : 'Disabled for match'}
                  </div>
                </div>
                <button
                  onClick={() => setNoBallFreeHit((v) => !v)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                    noBallFreeHit
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {noBallFreeHit ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="bg-[#090e1a] border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <div className="text-sm font-extrabold text-white">Last Man Stands</div>
                  <div className="text-xs text-slate-400">
                    {lastManStands ? 'Single batter continues' : 'Standard 10-wicket innings'}
                  </div>
                </div>
                <button
                  onClick={() => setLastManStands((v) => !v)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-black transition cursor-pointer ${
                    lastManStands
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {lastManStands ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* NEXT CTA BUTTON */}
            <button
              onClick={() => setWizardStep(2)}
              className="mt-6 w-full py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Next: Team Details & Mandatory Jerseys <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 2: TEAM DETAILS & MANDATORY JERSEY NUMBERS                      */}
      {/* ==================================================================== */}
      {wizardStep === 2 && (
        <div className="max-w-6xl mx-auto px-4 pt-8">
          <div className="text-center mb-7">
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
              Team Details & Mandatory Jersey Numbers
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Use a Unique Team ID to instantly load or save team rosters and jersey numbers.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[
              {
                slot: 1,
                badge: 'TEAM 1',
                accent: 'emerald',
                idVal: team1Id,
                setIdVal: setTeam1Id,
                nameVal: team1Name,
                setNameVal: setTeam1Name,
                lookupVal: team1Lookup,
                setLookupVal: setTeam1Lookup,
                roster: team1Roster,
                setRoster: setTeam1Roster,
              },
              {
                slot: 2,
                badge: 'TEAM 2',
                accent: 'sky',
                idVal: team2Id,
                setIdVal: setTeam2Id,
                nameVal: team2Name,
                setNameVal: setTeam2Name,
                lookupVal: team2Lookup,
                setLookupVal: setTeam2Lookup,
                roster: team2Roster,
                setRoster: setTeam2Roster,
              },
            ].map((t) => (
              <div
                key={t.slot}
                className="bg-[#0e1525] border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xl"
              >
                <div className="flex items-center justify-between mb-4">
                  <span
                    className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${
                      t.slot === 1 ? 'text-emerald-400' : 'text-sky-400'
                    }`}
                  >
                    <Shield className="w-4 h-4" /> {t.badge}
                  </span>
                  <span className="text-xs text-slate-400">
                    {playersPerTeam} Players • Jersey # Mandatory
                  </span>
                </div>

                {/* Quick Access By Unique Team ID */}
                <div className="bg-[#090e1a] border border-slate-800 rounded-2xl p-3.5 mb-4">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-sky-400 mb-2">
                    <span>Quick Access By Unique Team ID</span>
                    <span className="text-slate-400">
                      {Object.keys(savedTeamsDb).length} saved IDs
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      list={`saved-teams-list-${t.slot}`}
                      value={t.lookupVal}
                      onChange={(e) => t.setLookupVal(e.target.value)}
                      placeholder="ENTER TEAM ID (E.G. TM1-1001)"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#101827] border border-slate-700 text-xs font-bold text-white uppercase focus:outline-none focus:border-sky-400"
                    />
                    <datalist id={`saved-teams-list-${t.slot}`}>
                      {Object.values(savedTeamsDb).map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                    </datalist>
                    <button
                      onClick={() => handleLoadTeamById(t.slot)}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs transition cursor-pointer"
                    >
                      Load ID
                    </button>
                  </div>
                </div>

                {/* Unique Team ID & Team Name */}
                <div className="grid grid-cols-12 gap-2.5 mb-4">
                  <div className="col-span-5">
                    <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                      Unique Team ID *
                    </label>
                    <input
                      type="text"
                      value={t.idVal}
                      onChange={(e) => t.setIdVal(e.target.value.toUpperCase())}
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090e1a] border border-slate-700 text-xs font-black text-amber-300 uppercase"
                    />
                  </div>
                  <div className="col-span-7">
                    <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                      Team Name
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={t.nameVal}
                        onChange={(e) => t.setNameVal(e.target.value)}
                        className="flex-1 px-3 py-2.5 rounded-xl bg-[#090e1a] border border-slate-700 text-xs font-extrabold text-white"
                      />
                      <button
                        onClick={() => handleSaveTeamToDb(t.slot)}
                        className="px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs shrink-0 cursor-pointer"
                      >
                        Save ID
                      </button>
                    </div>
                  </div>
                </div>

                {/* Mandatory Jersey Number + Player Name Rows */}
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {t.roster.map((player, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <div className="flex items-center bg-[#090e1a] border border-slate-800 rounded-xl px-2.5 py-2 w-20 shrink-0">
                        <span className="text-xs font-black text-amber-400 mr-1">#</span>
                        <input
                          type="number"
                          min="0"
                          max="999"
                          value={player.jersey}
                          onChange={(e) => {
                            const copy = [...t.roster];
                            copy[idx] = { ...copy[idx], jersey: Number(e.target.value) };
                            t.setRoster(copy);
                          }}
                          className="w-full bg-transparent text-xs font-black text-white focus:outline-none"
                        />
                      </div>
                      <input
                        type="text"
                        value={player.name}
                        onChange={(e) => {
                          const copy = [...t.roster];
                          copy[idx] = { ...copy[idx], name: e.target.value };
                          t.setRoster(copy);
                        }}
                        className="flex-1 px-3.5 py-2 rounded-xl bg-[#090e1a] border border-slate-800 text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Footer Navigation */}
          <div className="flex items-center gap-4 mt-6">
            <button
              onClick={() => setWizardStep(1)}
              className="px-6 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" /> Back
            </button>
            <button
              onClick={() => {
                if (!team1Name.trim() || !team2Name.trim()) {
                  showToast('Both Team Names are required.');
                  return;
                }
                setCoinResult(null);
                setWizardStep(3);
              }}
              className="flex-1 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Next: Coin Toss <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 3: INTERACTIVE COIN TOSS                                        */}
      {/* ==================================================================== */}
      {wizardStep === 3 && (
        <div className="max-w-2xl mx-auto px-4 pt-10">
          <div className="bg-[#0e1525] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            {/* 1. Which Team Calls */}
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
              1. Which Team Calls the Coin?
            </div>
            <div className="grid grid-cols-2 gap-3 mb-6">
              {[
                { key: 'team1', name: team1Name, id: team1Id },
                { key: 'team2', name: team2Name, id: team2Id },
              ].map((tm) => {
                const active = callingTeam === tm.key;
                return (
                  <button
                    key={tm.key}
                    onClick={() => setCallingTeam(tm.key)}
                    className={`p-4 rounded-2xl border text-center transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-[#090e1a] border-slate-800 text-white hover:border-slate-700'
                    }`}
                  >
                    <div className="font-black text-base">{tm.name}</div>
                    <div
                      className={`text-[10px] font-extrabold uppercase tracking-wider mt-0.5 ${
                        active ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {active ? 'Calling Captain' : 'Tap to Call'}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 2. Heads / Tails & 3D Spinning Gold Coin */}
            <div className="bg-[#090e1a] border border-slate-800 rounded-2xl p-6 text-center mb-6">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">
                2. {callingTeam === 'team1' ? team1Name : team2Name} Calls:
              </div>
              <div className="inline-flex gap-2 mb-6">
                {['HEADS', 'TAILS'].map((side) => (
                  <button
                    key={side}
                    onClick={() => setTossCall(side)}
                    className={`px-6 py-2 rounded-xl text-xs font-black tracking-wider border transition cursor-pointer ${
                      tossCall === side
                        ? 'bg-amber-400 border-amber-300 text-slate-950'
                        : 'bg-[#101827] border-slate-700 text-slate-300'
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>

              <div className="flex flex-col items-center">
                <div
                  onClick={handleFlipCoin}
                  className={`w-28 h-28 rounded-full bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-400 border-4 border-amber-200/70 shadow-2xl flex flex-col items-center justify-center cursor-pointer select-none ${
                    isFlipping ? 'animate-coin-flip' : 'hover:scale-105 transition-transform'
                  }`}
                >
                  <span className="text-[10px] font-black uppercase text-amber-900">
                    {isFlipping ? 'TOSSING' : coinResult ? 'RESULT' : 'TAP COIN'}
                  </span>
                  <span className="text-lg font-black text-amber-950">
                    {isFlipping ? '...' : coinResult || 'FLIP'}
                  </span>
                </div>

                {coinResult ? (
                  <div className="mt-4 px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-emerald-300">
                    Landed on <strong>{coinResult}</strong> ({callingTeam === 'team1' ? team1Name : team2Name} called {tossCall})
                    <div className="text-amber-300 font-black mt-0.5">
                      🏆 {tossWinnerKey === 'team1' ? team1Name : team2Name} won the toss!
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 mt-4">
                    Tap the coin above to toss — independent random physics
                  </p>
                )}
              </div>
            </div>

            {/* 3. Toss Winning Team Selector */}
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
              Toss Winning Team
            </div>
            <div className="grid grid-cols-2 gap-3 mb-6">
              {[
                { key: 'team1', name: team1Name, id: team1Id },
                { key: 'team2', name: team2Name, id: team2Id },
              ].map((tm) => {
                const active = tossWinnerKey === tm.key;
                return (
                  <button
                    key={tm.key}
                    onClick={() => setTossWinnerKey(tm.key)}
                    className={`p-3.5 rounded-2xl border text-center transition cursor-pointer ${
                      active
                        ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                        : 'bg-[#090e1a] border-slate-800 text-white'
                    }`}
                  >
                    <div className="font-black text-sm">{tm.name}</div>
                    <div className={`text-[10px] font-bold ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                      {tm.id}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setWizardStep(2)}
                className="px-5 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
              >
                Back
              </button>
              <button
                onClick={() => setWizardStep(4)}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                Next: Toss Decision <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 4: COIN TOSS DECISION (BAT FIRST / BOWL FIRST)                  */}
      {/* ==================================================================== */}
      {wizardStep === 4 && (
        <div className="max-w-2xl mx-auto px-4 pt-10">
          {/* Top Progress Pill Bar */}
          <div className="flex flex-wrap items-center justify-center gap-2 mb-8 text-xs font-bold">
            {['1 Format & Rules', '2 Teams & Jerseys', '3 Coin Toss', '4 Toss Decision', '5 Strike & Bowl'].map(
              (label, idx) => (
                <span
                  key={label}
                  className={`px-3 py-1.5 rounded-full border ${
                    idx + 1 === 4
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-black'
                      : idx + 1 < 4
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-[#0e1525] border-slate-800 text-slate-500'
                  }`}
                >
                  {label}
                </span>
              )
            )}
          </div>

          <div className="text-center mb-6">
            <span className="text-[11px] font-black uppercase tracking-widest text-amber-400">
              Captain's Call
            </span>
            <h1 className="text-3xl font-black text-white mt-1">Coin Toss Decision</h1>
            <p className="text-xs text-slate-400 mt-1">
              <strong className="text-white">
                {tossWinnerKey === 'team1' ? team1Name : team2Name}
              </strong>{' '}
              won the toss. Choose what they elected to do first.
            </p>
          </div>

          <div className="bg-[#0e1525] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center justify-between bg-[#090e1a] border border-slate-800 rounded-2xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center">
                  <Trophy className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-extrabold uppercase text-slate-400">
                    Toss Winner
                  </div>
                  <div className="text-base font-black text-white">
                    {tossWinnerKey === 'team1' ? team1Name : team2Name}
                  </div>
                </div>
              </div>
              <span className="text-xs font-extrabold text-emerald-400">
                Elected to {tossDecision}
              </span>
            </div>

            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3">
              {tossWinnerKey === 'team1' ? team1Name : team2Name} Elected To
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
              {[
                {
                  choice: 'Bat First',
                  sub: `${tossWinnerKey === 'team1' ? team1Name : team2Name} sets the target`,
                },
                {
                  choice: 'Bowl First',
                  sub: `${tossWinnerKey === 'team1' ? team2Name : team1Name} bats first`,
                },
              ].map((opt) => {
                const active = tossDecision === opt.choice;
                return (
                  <button
                    key={opt.choice}
                    onClick={() => setTossDecision(opt.choice)}
                    className={`p-5 rounded-2xl border text-center transition cursor-pointer ${
                      active
                        ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-lg'
                        : 'bg-[#090e1a] border-slate-800 text-white hover:border-slate-700'
                    }`}
                  >
                    <div className="text-base font-black">{opt.choice}</div>
                    <div
                      className={`text-xs mt-1 ${
                        active ? 'text-slate-900 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#090e1a] border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between text-xs mb-6">
              <span className="text-slate-400">1st Innings Batting</span>
              <span className="font-black text-sky-400">{innings1Teams.batting.name}</span>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setWizardStep(3)}
                className="px-5 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 inline mr-1" /> Back
              </button>
              <button
                onClick={() => openLineupStepForInnings(1)}
                className="flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                Next: Strike & Opening Bowler <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 5: OPENERS, FIRST STRIKE & OPENING BOWLER                       */}
      {/* ==================================================================== */}
      {wizardStep === 5 && (
        <div className="max-w-2xl mx-auto px-4 pt-10">
          <div className="flex flex-wrap items-center justify-center gap-2 mb-8 text-xs font-bold">
            {['1 Format & Rules', '2 Teams & Jerseys', '3 Coin Toss', '4 Toss Decision', '5 Strike & Bowl'].map(
              (label, idx) => (
                <span
                  key={label}
                  className={`px-3 py-1.5 rounded-full border ${
                    idx + 1 === 5
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950 font-black'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                  }`}
                >
                  {label}
                </span>
              )
            )}
          </div>

          <div className="text-center mb-6">
            <span className="text-[11px] font-black uppercase tracking-widest text-emerald-400">
              Lineup & Opening Bowler
            </span>
            <h1 className="text-3xl font-black text-white mt-1">
              Openers, First Strike & Opening Bowler
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Innings {setupForInnings}:{' '}
              <strong className="text-white">{activeSetupTeams.batting.name}</strong> batting vs{' '}
              <strong className="text-white">{activeSetupTeams.bowling.name}</strong> bowling
            </p>
          </div>

          <div className="bg-[#0e1525] border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                  Opening Batter 1 ({activeSetupTeams.batting.name})
                </label>
                <select
                  value={opener1Idx}
                  onChange={(e) => setOpener1Idx(Number(e.target.value))}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#090e1a] border border-slate-700 text-sm font-bold text-white"
                >
                  {activeSetupTeams.batting.squad.map((p, idx) => (
                    <option key={idx} value={idx}>
                      #{p.jersey} {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                  Opening Batter 2 ({activeSetupTeams.batting.name})
                </label>
                <select
                  value={opener2Idx}
                  onChange={(e) => setOpener2Idx(Number(e.target.value))}
                  className="w-full px-3.5 py-3 rounded-xl bg-[#090e1a] border border-slate-700 text-sm font-bold text-white"
                >
                  {activeSetupTeams.batting.squad.map((p, idx) => (
                    <option key={idx} value={idx}>
                      #{p.jersey} {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Who Faces First Ball */}
            <div className="bg-[#090e1a] border border-slate-800 rounded-2xl p-4">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2.5">
                Who Will Face the First Ball (On Strike *)?
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { role: 'opener1', player: activeSetupTeams.batting.squad[opener1Idx] },
                  { role: 'opener2', player: activeSetupTeams.batting.squad[opener2Idx] },
                ].map((op) => {
                  const active = firstStrikerRole === op.role;
                  return (
                    <button
                      key={op.role}
                      onClick={() => setFirstStrikerRole(op.role)}
                      className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-black border transition cursor-pointer ${
                        active
                          ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                          : 'bg-[#101827] border-slate-800 text-slate-300'
                      }`}
                    >
                      {op.player?.name} * (Striker)
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Opening Bowler */}
            <div>
              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                Opening Bowler ({activeSetupTeams.bowling.name})
              </label>
              <select
                value={openingBowlerIdx}
                onChange={(e) => setOpeningBowlerIdx(Number(e.target.value))}
                className="w-full px-3.5 py-3 rounded-xl bg-[#090e1a] border border-slate-700 text-sm font-bold text-white"
              >
                {activeSetupTeams.bowling.squad.map((p, idx) => (
                  <option key={idx} value={idx}>
                    #{p.jersey} {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => (setupForInnings === 1 ? setWizardStep(4) : setWizardStep('live'))}
                className="px-5 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 inline mr-1" /> Back
              </button>
              <button
                onClick={handleLaunchInnings}
                className="flex-1 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" /> Start Live Scoring
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* STEP 6: LIVE MATCH CONSOLE, CHARTS, CHAMPIONS OVERLAY & PDF EXPORT   */}
      {/* ==================================================================== */}
      {wizardStep === 'live' && activeInnings && (
        <div className="max-w-6xl mx-auto px-4 pt-4">
          {/* TOP BROADCAST NAVBAR */}
          <div className="bg-[#0e1525] border border-slate-800 rounded-2xl px-4 py-3 mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm flex items-center justify-center">
                CP
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-black text-sm sm:text-base text-white">
                    {team1Name} vs {team2Name}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 text-[10px] font-extrabold">
                    {selectedFormat === 'CUSTOM' ? 'Custom Tournament' : `${selectedFormat} League`}
                  </span>
                  {noBallFreeHit && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 text-[10px] font-extrabold">
                      Free Hit: FIXED ON
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-400">
                  Toss: {tossWinnerKey === 'team1' ? team1Name : team2Name} ({tossDecision})
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {innings1 && (
                <button
                  onClick={() => setCurrentInningsNum(1)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                    currentInningsNum === 1
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Inn 1
                </button>
              )}
              {innings2 && (
                <button
                  onClick={() => setCurrentInningsNum(2)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                    currentInningsNum === 2
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  Inn 2
                </button>
              )}
              {(innings2 || manualMatchOutcome) && (
                <button
                  onClick={() => setShowPdfModal(true)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-400" /> Match PDF
                </button>
              )}
              <button
                onClick={() => {
                  setDlsOversInput(totalOvers);
                  setShowRulesModal(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-300 text-xs font-extrabold cursor-pointer"
              >
                Modify Overs / Declare Win
              </button>
              <button
                onClick={() => setSoundEnabled((s) => !s)}
                className="p-2 rounded-lg bg-slate-800 text-slate-200 cursor-pointer"
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
              <button
                onClick={resetAll}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 text-xs font-bold cursor-pointer"
              >
                New Match
              </button>
            </div>
          </div>

          {/* LIVE SCORE HERO CARD */}
          <div className="bg-gradient-to-r from-[#0d1926] via-[#0e1b29] to-[#0a2224] border border-slate-800 rounded-3xl p-5 sm:p-6 mb-4 shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/30 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                    {activeInnings.battingTeam} • Innings {currentInningsNum}
                  </span>
                  {activeInnings.freeHitNext && (
                    <span className="px-2.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-black uppercase animate-pulse">
                      FREE HIT BALL
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-baseline gap-3">
                  <span className="text-4xl sm:text-5xl font-black text-white tabular-nums">
                    {activeInnings.runs}/{activeInnings.wickets}
                  </span>
                  <span className="text-lg sm:text-xl font-bold text-slate-400 tabular-nums">
                    ({formatOvers(activeInnings.legalBalls, ballsPerOver)} / {totalOvers} Ov)
                  </span>
                </div>

                {currentInningsNum === 2 && targetScore !== null && !activeInnings.completed && (
                  <div className="mt-1.5 text-xs font-bold text-amber-300">
                    Target: {targetScore} • {activeInnings.battingTeam} need{' '}
                    <span className="text-white font-black">
                      {Math.max(0, targetScore - activeInnings.runs)} runs
                    </span>{' '}
                    from{' '}
                    <span className="text-white font-black">
                      {Math.max(0, maxBalls - activeInnings.legalBalls)} balls
                    </span>
                  </div>
                )}

                <div className="mt-2 text-xs text-slate-400">
                  {currentInningsNum === 1 ? '1st Innings' : '2nd Innings'} • Bowling:{' '}
                  <strong className="text-slate-200">{activeInnings.bowlingTeam}</strong>
                </div>
              </div>

              {/* Right Metrics Box & Action Trigger */}
              <div className="flex flex-col items-end gap-3">
                <div className="grid grid-cols-3 gap-2 bg-[#090e1a]/90 border border-slate-800 rounded-2xl px-4 py-2.5 text-center">
                  <div>
                    <div className="text-[10px] font-extrabold text-slate-400">CRR</div>
                    <div className="text-sm font-black text-white tabular-nums">
                      {calcRunRate(activeInnings.runs, activeInnings.legalBalls, ballsPerOver)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold text-slate-400">PARTNERSHIP</div>
                    <div className="text-sm font-black text-emerald-400 tabular-nums">
                      {activeInnings.partnershipRuns} ({activeInnings.partnershipBalls})
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-extrabold text-slate-400">EXTRAS</div>
                    <div className="text-sm font-black text-amber-300 tabular-nums">
                      {activeInnings.extras.total}
                    </div>
                  </div>
                </div>

                {currentInningsNum === 1 && activeInnings.completed && !innings2 && (
                  <button
                    onClick={() => openLineupStepForInnings(2)}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    Start Innings 2 <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Match Result Strip inside Live Dashboard */}
            {matchOutcome && (
              <div className="mt-4 pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-amber-400 block">
                    🏆 Champions • Match Result
                  </span>
                  <div className="text-lg sm:text-xl font-black text-white">{matchOutcome.text}</div>
                  {playerOfTheMatch && (
                    <div className="mt-2 inline-flex flex-wrap items-center gap-2 bg-amber-400/10 border border-amber-400/30 rounded-xl px-3 py-1.5 text-xs">
                      <Award className="w-4 h-4 text-amber-400 shrink-0" />
                      <span className="text-amber-300 font-extrabold">Player of the Match:</span>
                      <strong className="text-white">
                        #{playerOfTheMatch.jersey} {playerOfTheMatch.name}
                      </strong>
                      <span className="text-slate-300">
                        ({playerOfTheMatch.team} • {playerOfTheMatch.summary || 'All-round impact'})
                      </span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    <button
                      onClick={() => setShowChampionsOverlay(true)}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-extrabold cursor-pointer"
                    >
                      Replay Celebration
                    </button>
                    <button
                      onClick={() => setShowPdfModal(true)}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Download Full Match PDF
                    </button>
                  </div>
                </div>

                {/* INLINE SCANNABLE QR CODE CARD ON DASHBOARD */}
                <div className="flex items-center gap-3.5 bg-[#090e1a] border border-emerald-500/30 rounded-2xl p-3 shadow-lg">
                  <ScannableQrSvg value={scannableQrLink} size={84} />
                  <div className="text-left max-w-[175px]">
                    <div className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                      Scan QR For Phone PDF
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                      Scan with mobile camera to open scorecard & save PDF.
                    </p>
                    <button
                      onClick={() => setShowQrModal(true)}
                      className="mt-1.5 text-[11px] font-black text-sky-400 hover:text-sky-300 underline cursor-pointer"
                    >
                      Enlarge / Set Live URL
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4 SUB-NAVIGATION TABS */}
          <div className="grid grid-cols-4 gap-2 bg-[#0e1525] border border-slate-800 p-1.5 rounded-2xl mb-4">
            {[
              { id: 'console', label: 'Live Console', icon: Activity },
              { id: 'scorecard', label: 'Full Scorecard', icon: FileText },
              { id: 'charts', label: 'Charts (3)', icon: BarChart3 },
              { id: 'commentary', label: 'Ball-by-Ball', icon: ListOrdered },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#172338] text-white border border-slate-700'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB: LIVE CONSOLE */}
          {activeTab === 'console' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* LEFT 7 COLS: ACTIVE BATTERS, CURRENT BOWLER, THIS OVER */}
              <div className="lg:col-span-7 space-y-4">
                {/* Active Batters Table */}
                <div className="bg-[#0e1525] border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Active Batters
                    </span>
                    <button
                      onClick={handleSwapStrike}
                      className="text-xs font-extrabold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" /> Swap Strike
                    </button>
                  </div>

                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
                        <th className="pb-2">Batter</th>
                        <th className="pb-2 text-right">R</th>
                        <th className="pb-2 text-right">B</th>
                        <th className="pb-2 text-right">4s</th>
                        <th className="pb-2 text-right">6s</th>
                        <th className="pb-2 text-right">SR</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {[activeInnings.strikerIndex, activeInnings.nonStrikerIndex]
                        .filter((idx) => idx !== null && activeInnings.batters[idx])
                        .map((idx, pos) => {
                          const b = activeInnings.batters[idx];
                          const isStriker = pos === 0;
                          const sr = b.balls > 0 ? ((b.runs / b.balls) * 100).toFixed(1) : '0.0';
                          return (
                            <tr key={b.id}>
                              <td className="py-3 font-extrabold text-white">
                                <span className="text-amber-400 mr-1.5">#{b.jersey}</span>
                                {b.name}
                                {isStriker && <span className="text-emerald-400 ml-1">*</span>}
                              </td>
                              <td className="py-3 text-right font-black text-white tabular-nums">
                                {b.runs}
                              </td>
                              <td className="py-3 text-right text-slate-400 tabular-nums">
                                {b.balls}
                              </td>
                              <td className="py-3 text-right text-slate-400 tabular-nums">
                                {b.fours}
                              </td>
                              <td className="py-3 text-right text-slate-400 tabular-nums">
                                {b.sixes}
                              </td>
                              <td className="py-3 text-right text-slate-300 tabular-nums">{sr}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                {/* Current Bowler Table */}
                <div className="bg-[#0e1525] border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Current Bowler
                    </span>
                    <select
                      value={activeInnings.currentBowlerIndex}
                      onChange={(e) => handleSelectNextBowler(Number(e.target.value))}
                      className="text-xs font-bold bg-[#090e1a] border border-slate-700 text-amber-300 rounded-lg px-2.5 py-1"
                    >
                      {activeInnings.bowlers.map((bw, idx) => (
                        <option key={bw.id} value={idx}>
                          Change Bowler: #{bw.jersey} {bw.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(() => {
                    const bw = activeInnings.bowlers[activeInnings.currentBowlerIndex];
                    if (!bw) return null;
                    return (
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
                            <th className="pb-2">Bowler</th>
                            <th className="pb-2 text-right">O</th>
                            <th className="pb-2 text-right">M</th>
                            <th className="pb-2 text-right">R</th>
                            <th className="pb-2 text-right">W</th>
                            <th className="pb-2 text-right">ECON</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr>
                            <td className="pt-2.5 font-extrabold text-white">
                              <span className="text-amber-400 mr-1.5">#{bw.jersey}</span>
                              {bw.name}
                            </td>
                            <td className="pt-2.5 text-right tabular-nums">
                              {formatOvers(bw.legalBalls, ballsPerOver)}
                            </td>
                            <td className="pt-2.5 text-right text-slate-400 tabular-nums">
                              {bw.maidens}
                            </td>
                            <td className="pt-2.5 text-right tabular-nums">{bw.runsConceded}</td>
                            <td className="pt-2.5 text-right font-black text-emerald-400 tabular-nums">
                              {bw.wickets}
                            </td>
                            <td className="pt-2.5 text-right text-slate-300 tabular-nums">
                              {calcRunRate(bw.runsConceded, bw.legalBalls, ballsPerOver)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    );
                  })()}
                </div>

                {/* THIS OVER BALL PILLS */}
                <div className="bg-[#0e1525] border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      This Over ({Math.floor(activeInnings.legalBalls / ballsPerOver) + 1})
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      Runs this over: <strong className="text-white">{activeInnings.currentOverRuns}</strong>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {activeInnings.currentOverBalls.length === 0 ? (
                      <span className="text-xs text-slate-500">
                        Waiting for first ball of over...
                      </span>
                    ) : (
                      activeInnings.currentOverBalls.map((b, i) => (
                        <span
                          key={i}
                          className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-black ${
                            b.isWicket
                              ? 'bg-rose-600 text-white'
                              : b.badge === '6'
                              ? 'bg-purple-600 text-white'
                              : b.badge === '4'
                              ? 'bg-emerald-500 text-slate-950'
                              : b.isExtra
                              ? 'bg-amber-500/20 border border-amber-400 text-amber-300'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {b.badge}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT 5 COLS: BALL SCORING KEYPAD & EXTRAS/PENALTIES */}
              <div className="lg:col-span-5">
                <div className="bg-[#0e1525] border border-slate-800 rounded-2xl p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Ball Scoring Keypad
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleUndo}
                        disabled={undoStack.length === 0}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Undo
                      </button>
                      <button
                        onClick={handleRedo}
                        disabled={redoStack.length === 0}
                        className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" /> Redo
                      </button>
                    </div>
                  </div>

                  {/* Need New Batter / Bowler Prompts */}
                  {activeInnings.needNewBatter ? (
                    <div className="bg-[#090e1a] border border-rose-500/40 rounded-2xl p-4">
                      <div className="text-sm font-black text-rose-400 mb-2">
                        Select Incoming Batter
                      </div>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {activeInnings.batters.map((b, idx) =>
                          b.status === 'yet_to_bat' ? (
                            <button
                              key={b.id}
                              onClick={() => handleSelectIncomingBatter(idx)}
                              className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-900 hover:bg-emerald-500/20 border border-slate-800 text-xs font-bold text-white flex justify-between cursor-pointer"
                            >
                              <span>
                                #{b.jersey} {b.name}
                              </span>
                              <span className="text-emerald-400">Send In →</span>
                            </button>
                          ) : null
                        )}
                      </div>
                    </div>
                  ) : activeInnings.needNewBowler ? (
                    <div className="bg-[#090e1a] border border-amber-500/40 rounded-2xl p-4">
                      <div className="text-sm font-black text-amber-300 mb-1">
                        Over Complete — Select Next Bowler
                      </div>
                      <div className="text-[11px] text-slate-400 mb-3">{quotaInfo.subtext}</div>
                      <div className="space-y-2 max-h-60 overflow-y-auto">
                        {activeInnings.bowlers.map((bw, idx) => {
                          const oversBowled = Math.floor(bw.legalBalls / ballsPerOver);
                          const hitQuota = oversBowled >= quotaInfo.maxPerBowler;
                          const consecutive = idx === activeInnings.lastOverBowlerIndex;
                          const disabled = hitQuota || consecutive;
                          return (
                            <button
                              key={bw.id}
                              disabled={disabled}
                              onClick={() => handleSelectNextBowler(idx)}
                              className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-bold flex justify-between ${
                                disabled
                                  ? 'bg-slate-950 border-slate-900 text-slate-600 cursor-not-allowed'
                                  : 'bg-slate-900 hover:bg-emerald-500/20 border-slate-800 text-white cursor-pointer'
                              }`}
                            >
                              <span>
                                #{bw.jersey} {bw.name}
                              </span>
                              <span>
                                {consecutive
                                  ? 'Bowled last over'
                                  : hitQuota
                                  ? `Max ${quotaInfo.maxPerBowler} ov reached`
                                  : `${formatOvers(bw.legalBalls, ballsPerOver)} Ov`}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* 0, 1, 2, 3, 4, 5, 6, OUT Grid */}
                      <div className="grid grid-cols-4 gap-2 mb-4">
                        {[0, 1, 2, 3, 4, 5, 6].map((run) => {
                          const isFour = run === 4;
                          const isSix = run === 6;
                          return (
                            <button
                              key={run}
                              disabled={activeInnings.completed}
                              onClick={() => handleRecordBall({ runsOffBat: run })}
                              className={`py-4 rounded-xl font-black text-lg transition active:scale-95 disabled:opacity-40 cursor-pointer ${
                                isFour
                                  ? 'bg-blue-600 hover:bg-blue-500 text-white'
                                  : isSix
                                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                  : 'bg-[#172136] hover:bg-[#1e2c47] text-white border border-slate-700/60'
                              }`}
                            >
                              {run}
                            </button>
                          );
                        })}
                        <button
                          disabled={activeInnings.completed}
                          onClick={() => {
                            setWicketDeliveryType('Legal Ball');
                            setWicketType('Caught');
                            setWicketWhoOut('striker');
                            setWicketFielder('');
                            setWicketRuns(0);
                            const nextBat = activeInnings.batters.findIndex(
                              (b) => b.status === 'yet_to_bat'
                            );
                            setWicketNextBatterIdx(nextBat >= 0 ? String(nextBat) : '');
                            setShowWicketModal(true);
                          }}
                          className="py-4 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-black text-sm uppercase tracking-wider transition active:scale-95 cursor-pointer"
                        >
                          OUT
                        </button>
                      </div>

                      {/* EXTRAS & PENALTIES */}
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-2">
                        Extras & Penalties
                      </div>
                      <div className="grid grid-cols-4 gap-2 mb-2.5">
                        {[
                          { code: 'WD', label: 'Wide' },
                          { code: 'NB', label: 'No-Ball' },
                          { code: 'B', label: 'Bye' },
                          { code: 'LB', label: 'Leg Bye' },
                        ].map((ex) => (
                          <button
                            key={ex.code}
                            disabled={activeInnings.completed}
                            onClick={() =>
                              handleRecordBall({
                                extraType: ex.code,
                                extraRuns: ex.code === 'B' || ex.code === 'LB' ? 1 : 0,
                              })
                            }
                            className="py-2.5 rounded-xl bg-[#172136] hover:bg-amber-500/20 border border-slate-700/70 text-xs font-extrabold text-slate-200 disabled:opacity-40 cursor-pointer"
                          >
                            {ex.label}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          disabled={activeInnings.completed}
                          onClick={() => handlePenaltyRuns(5)}
                          className="py-2.5 rounded-xl bg-[#172136] hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          +5 Penalty Runs
                        </button>
                        <button
                          disabled={activeInnings.completed}
                          onClick={handleSwapStrike}
                          className="py-2.5 rounded-xl bg-[#172136] hover:bg-slate-800 border border-slate-700/70 text-xs font-bold text-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          Manual Strike Swap
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB: FULL SCORECARD */}
          {activeTab === 'scorecard' && (
            <div>
              {innings2 && renderScorecardBlock(innings2, '2nd Innings', false)}
              {innings1 && renderScorecardBlock(innings1, '1st Innings', false)}
            </div>
          )}

          {/* TAB: CHARTS (3) */}
          {activeTab === 'charts' && renderAnalyticsCharts(false)}

          {/* TAB: BALL-BY-BALL */}
          {activeTab === 'commentary' && (
            <div className="bg-[#0e1525] border border-slate-800 rounded-2xl p-5">
              <h3 className="text-sm font-black uppercase tracking-wider text-slate-300 mb-4">
                Ball-by-Ball Commentary ({activeInnings.battingTeam})
              </h3>
              <div className="divide-y divide-slate-800">
                {activeInnings.ballByBall.map((b) => (
                  <div key={b.id} className="py-3 flex items-center gap-3 text-xs sm:text-sm">
                    <span className="text-slate-500 font-bold w-10 tabular-nums">
                      {b.overDisplay}
                    </span>
                    <span
                      className={`w-8 h-8 rounded-full shrink-0 flex items-center justify-center text-xs font-black ${
                        b.isWicket
                          ? 'bg-rose-600 text-white'
                          : b.badge === '6'
                          ? 'bg-emerald-500 text-slate-950'
                          : b.badge === '4'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-800 text-white'
                      }`}
                    >
                      {b.badge}
                    </span>
                    <span className="text-slate-200">{b.desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* RECORD WICKET / DISMISSAL MODAL (ALL 11 ICC OPTIONS)                 */}
      {/* ==================================================================== */}
      {showWicketModal && activeInnings && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0e1525] border border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl text-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                Record Wicket / Dismissal
              </h3>
              <button
                onClick={() => setShowWicketModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Delivery Type */}
            <div className="mb-4">
              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                Delivery Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['Legal Ball', 'Wide Ball', 'No-Ball'].map((dt) => (
                  <button
                    key={dt}
                    onClick={() => setWicketDeliveryType(dt)}
                    className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      wicketDeliveryType === dt
                        ? 'bg-sky-500 border-sky-400 text-slate-950'
                        : 'bg-[#090e1a] border-slate-800 text-slate-300'
                    }`}
                  >
                    {dt}
                  </button>
                ))}
              </div>
            </div>

            {/* Dismissal Type (All 11 Options) */}
            <div className="mb-4">
              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                Dismissal Type (All Options)
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {DISMISSAL_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setWicketType(opt)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-extrabold border truncate cursor-pointer ${
                      wicketType === opt
                        ? 'bg-rose-600 border-rose-400 text-white'
                        : 'bg-[#090e1a] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {/* Batter Out */}
            <div className="mb-4">
              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1.5">
                Batter Out
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setWicketWhoOut('striker')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    wicketWhoOut === 'striker'
                      ? 'bg-rose-600/30 border-rose-500 text-white'
                      : 'bg-[#090e1a] border-slate-800 text-slate-400'
                  }`}
                >
                  Striker: {activeInnings.batters[activeInnings.strikerIndex]?.name}
                </button>
                {activeInnings.nonStrikerIndex !== null && (
                  <button
                    onClick={() => setWicketWhoOut('nonStriker')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                      wicketWhoOut === 'nonStriker'
                        ? 'bg-rose-600/30 border-rose-500 text-white'
                        : 'bg-[#090e1a] border-slate-800 text-slate-400'
                    }`}
                  >
                    Non-Striker: {activeInnings.batters[activeInnings.nonStrikerIndex]?.name}
                  </button>
                )}
              </div>
            </div>

            {/* Fielder & Runs Completed */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Fielder / Keeper
                </label>
                <select
                  value={wicketFielder}
                  onChange={(e) => setWicketFielder(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090e1a] border border-slate-700 text-xs font-bold text-white"
                >
                  <option value="">-- Optional --</option>
                  {activeInnings.bowlers.map((p) => (
                    <option key={p.id} value={p.name}>
                      #{p.jersey} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                  Runs Completed Before Out
                </label>
                <select
                  value={wicketRuns}
                  onChange={(e) => setWicketRuns(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#090e1a] border border-slate-700 text-xs font-bold text-white"
                >
                  {[0, 1, 2, 3].map((r) => (
                    <option key={r} value={r}>
                      {r} Run{r !== 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Incoming Next Batter */}
            <div className="mb-5">
              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                Incoming Next Batter
              </label>
              <select
                value={wicketNextBatterIdx}
                onChange={(e) => setWicketNextBatterIdx(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#090e1a] border border-slate-700 text-xs font-bold text-white"
              >
                <option value="">-- Select Later --</option>
                {activeInnings.batters.map((b, idx) =>
                  b.status === 'yet_to_bat' ? (
                    <option key={b.id} value={idx}>
                      #{b.jersey} {b.name}
                    </option>
                  ) : null
                )}
              </select>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowWicketModal(false)}
                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  const extraType =
                    wicketDeliveryType === 'Wide Ball'
                      ? 'WD'
                      : wicketDeliveryType === 'No-Ball'
                      ? 'NB'
                      : null;
                  handleRecordBall({
                    runsOffBat: wicketRuns,
                    extraType,
                    isWicket: true,
                    dismissalKind: wicketType,
                    fielderName: wicketFielder,
                    outBatterRole: wicketWhoOut,
                    chosenNextBatterIdx: wicketNextBatterIdx,
                  });
                  setShowWicketModal(false);
                }}
                className="flex-1 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
              >
                Confirm Wicket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* FULL-SCREEN TOURNAMENT CHAMPIONS FIREWORKS OVERLAY                   */}
      {/* ==================================================================== */}
      {showChampionsOverlay && matchOutcome && (
        <div className="no-print fixed inset-0 z-50 bg-[#050811]/95 backdrop-blur-md flex items-center justify-center p-4 overflow-hidden">
          {/* Confetti & Multi-Color Fireworks Rings */}
          <div className="pointer-events-none absolute inset-0">
            {[
              'bg-amber-400',
              'bg-emerald-400',
              'bg-sky-400',
              'bg-rose-500',
              'bg-purple-500',
              'bg-yellow-300',
              'bg-teal-400',
              'bg-pink-500',
            ].map((c, idx) => (
              <span
                key={idx}
                style={{ left: `${6 + idx * 12}%`, animationDelay: `${idx * 0.28}s` }}
                className={`absolute top-0 w-3 h-3 rounded-xs ${c} animate-confetti-drop`}
              />
            ))}
            <div className="absolute top-1/5 left-1/5 w-40 h-40 rounded-full border-4 border-dashed border-amber-400/60 animate-ping" />
            <div className="absolute bottom-1/5 right-1/5 w-44 h-44 rounded-full border-4 border-dashed border-emerald-400/60 animate-ping" />
            <div className="absolute top-1/3 right-1/4 w-32 h-32 rounded-full border-4 border-dotted border-sky-400/60 animate-ping" />
          </div>

          <div className="animate-stadium-slam relative z-10 bg-[#0d1526] border border-amber-400/50 rounded-3xl max-w-md w-full p-8 text-center shadow-2xl">
            <div className="animate-trophy-float w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500 via-yellow-300 to-amber-400 text-slate-950 flex items-center justify-center mx-auto mb-4 shadow-xl shadow-amber-500/20">
              <Trophy className="w-10 h-10" />
            </div>
            <div className="text-[11px] font-black uppercase tracking-widest text-amber-300 mb-1">
              🏆 Tournament Champions • Victory
            </div>
            <h2 className="text-3xl font-black text-white">{matchOutcome.text}</h2>
            {playerOfTheMatch && (
              <div className="mt-3 bg-[#090e1a] border border-amber-400/40 rounded-2xl px-4 py-3 text-left">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> Player of the Match
                </div>
                <div className="text-sm font-black text-white mt-0.5">
                  #{playerOfTheMatch.jersey} {playerOfTheMatch.name}{' '}
                  <span className="text-xs font-bold text-amber-300">({playerOfTheMatch.team})</span>
                </div>
                {playerOfTheMatch.summary && (
                  <div className="text-xs text-slate-300 mt-0.5">{playerOfTheMatch.summary}</div>
                )}
              </div>
            )}
            <p className="text-xs text-slate-400 mt-3 mb-6">
              Sensational performance! You can customize and download the official scorecard & graphs PDF anytime from the dashboard.
            </p>
            <button
              onClick={() => setShowChampionsOverlay(false)}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:brightness-110 text-slate-950 font-black text-sm shadow-lg transition cursor-pointer"
            >
              Continue to Dashboard
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* OFFICIAL MATCH SUMMARY & CUSTOMIZABLE PDF EXPORT MODAL               */}
      {/* ==================================================================== */}
      {showPdfModal && innings1 && (
        <div className="print-pdf-modal fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="bg-[#0e1525] border border-slate-700 rounded-3xl max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Top Customizer Bar */}
            <div className="no-print px-5 py-4 bg-[#090e1a] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-white font-black text-base">
                <FileText className="w-5 h-5 text-sky-400" />
                Official Match Summary & PDF Export
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print / Save as PDF
                </button>
                <button
                  onClick={() => setShowPdfModal(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Customize PDF Theme & Graph Toggles */}
            <div className="no-print px-5 py-3 bg-[#101827] border-b border-slate-800 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400 font-bold mr-1">Customize PDF Graphs:</span>
              {[
                { id: 'broadcast', label: 'Broadcast Blue & Amber', cls: 'bg-sky-500 text-slate-950' },
                { id: 'emerald', label: 'Emerald & Crimson', cls: 'bg-emerald-500 text-slate-950' },
                { id: 'royal', label: 'Royal Purple & Teal', cls: 'bg-purple-500 text-white' },
              ].map((th) => (
                <button
                  key={th.id}
                  onClick={() => setPdfTheme(th.id)}
                  className={`px-3 py-1 rounded-lg font-extrabold cursor-pointer ${
                    pdfTheme === th.id ? th.cls : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {th.label}
                </button>
              ))}

              <div className="flex flex-wrap gap-1.5 ml-auto">
                {[
                  { key: 'chart1', label: 'Chart 1 (Inn 1)' },
                  { key: 'chart2', label: 'Chart 2 (Inn 2)' },
                  { key: 'chart3', label: 'Chart 3 (Worm)' },
                  { key: 'wicketPins', label: 'Wicket Pins' },
                  { key: 'runBreakdown', label: 'Run Breakdown' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() =>
                      setPdfOptions((prev) => ({ ...prev, [opt.key]: !prev[opt.key] }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      pdfOptions[opt.key]
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-slate-800 text-slate-500'
                    }`}
                  >
                    {pdfOptions[opt.key] ? '✓ ' : ''}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* PRINTABLE WHITE OFFICIAL REPORT SHEET */}
            <div className="print-pdf-scroll overflow-y-auto p-4 sm:p-6 bg-slate-100">
              <div
                id="official-pdf-sheet"
                className="bg-white text-slate-900 rounded-2xl p-6 shadow-md border border-slate-200 max-w-4xl mx-auto"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-4">
                  <div>
                    <div
                      className={`text-[10px] font-black uppercase tracking-widest ${
                        pdfTheme === 'emerald'
                          ? 'text-emerald-700'
                          : pdfTheme === 'royal'
                          ? 'text-purple-700'
                          : 'text-sky-700'
                      }`}
                    >
                      CRICPULSE PRO • OFFICIAL MATCH REPORT
                    </div>
                    <h2 className="text-2xl font-black text-slate-900 mt-0.5">
                      {team1Name} ({team1Id}) vs {team2Name} ({team2Id})
                    </h2>
                    <p className="text-xs text-slate-500">
                      Format: {selectedFormat === 'CUSTOM' ? 'Custom Tournament' : selectedFormat} •{' '}
                      {totalOvers} Overs
                    </p>
                  </div>
                  <div className="text-right text-xs text-slate-500">
                    <div>Date: {new Date().toLocaleDateString()}</div>
                    <div>Squad Size: {playersPerTeam} Players</div>
                  </div>
                </div>

                {/* 4 Summary Boxes */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Competing Teams
                    </span>
                    <strong className="text-slate-900">
                      {team1Name} vs {team2Name}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Toss Won By
                    </span>
                    <strong className="text-slate-900">
                      {tossWinnerKey === 'team1' ? team1Name : team2Name}
                    </strong>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Elected To
                    </span>
                    <strong className="text-slate-900">{tossDecision}</strong>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                    <span className="text-[10px] font-bold uppercase text-emerald-700 block">
                      Match Result
                    </span>
                    <strong className="text-emerald-950">{matchOutcome?.text || 'In Progress'}</strong>
                  </div>
                </div>

                {/* Player of the Match Banner in Official PDF */}
                {playerOfTheMatch && (
                  <div className="mb-5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-amber-500 text-white font-black text-[10px] uppercase">
                        Player of the Match
                      </span>
                      <strong className="text-slate-900 text-sm">
                        #{playerOfTheMatch.jersey} {playerOfTheMatch.name}
                      </strong>
                      <span className="text-slate-600 font-semibold">({playerOfTheMatch.team})</span>
                    </div>
                    {playerOfTheMatch.summary && (
                      <span className="text-slate-700 font-bold">{playerOfTheMatch.summary}</span>
                    )}
                  </div>
                )}

                {/* Both Innings Scorecards */}
                {renderScorecardBlock(innings1, 'Innings 1', true)}
                {innings2 && renderScorecardBlock(innings2, 'Innings 2', true)}

                {/* Analytics Graphs */}
                <div className="mt-5">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-3">
                    Match Analytics & Progression Graphs
                  </h3>
                  {renderAnalyticsCharts(true)}
                </div>

                {/* Playing Squads Footer */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-5 pt-4 border-t border-slate-200 text-[11px] text-slate-600">
                  <div>
                    <strong className="text-slate-900 block mb-1">
                      {team1Name} ({team1Id}) Playing Squad:
                    </strong>
                    {team1Roster.map((p) => `#${p.jersey} ${p.name}`).join(', ')}
                  </div>
                  <div>
                    <strong className="text-slate-900 block mb-1">
                      {team2Name} ({team2Id}) Playing Squad:
                    </strong>
                    {team2Roster.map((p) => `#${p.jersey} ${p.name}`).join(', ')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* RULES / DLS / OVER MODIFIER & MID-OVER WINNER DECLARATION MODAL      */}
      {/* ==================================================================== */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#0e1525] border border-slate-700 rounded-3xl max-w-lg w-full p-6 shadow-2xl text-white">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-black">Modify Overs & Mid-Over Winner</h3>
              <button
                onClick={() => setShowRulesModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. MODIFY MATCH OVERS LIVE (DLS / SHORTENED MATCH) */}
            <div className="bg-[#090e1a] border border-sky-500/30 rounded-2xl p-4 mb-4">
              <div className="text-xs font-black uppercase tracking-wider text-sky-400 mb-1.5">
                1. Modify Total Match Overs Live
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                Adjust overs mid-match (e.g. rain delay). Bowling quota updates automatically.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={dlsOversInput}
                  onChange={(e) => setDlsOversInput(Number(e.target.value))}
                  className="w-24 px-3 py-2.5 rounded-xl bg-[#101827] border border-slate-700 text-sm font-black text-white"
                />
                <button
                  onClick={() => handleModifyOversLive(dlsOversInput)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                >
                  Apply {dlsOversInput} Overs & Recalculate Quota
                </button>
              </div>
              <div className="mt-2.5 text-[11px] text-amber-300 font-bold">
                Current Quota: {quotaInfo.headline}
              </div>
            </div>

            {/* 2. DECLARE WINNER IN THE MIDDLE OF AN OVER */}
            <div className="bg-[#090e1a] border border-emerald-500/30 rounded-2xl p-4 mb-4">
              <div className="text-xs font-black uppercase tracking-wider text-emerald-400 mb-1.5">
                2. Give Winning in the Middle of an Over
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                End the match immediately mid-over (forfeit, DLS/VJD target, rain washout, or referee award) and trigger the Champions Trophy & PDF report.
              </p>

              <label className="block text-[10px] font-extrabold uppercase text-slate-400 mb-1">
                Winning Reason / Method
              </label>
              <select
                value={customWinReason}
                onChange={(e) => setCustomWinReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[#101827] border border-slate-700 text-xs font-bold text-white mb-3"
              >
                <option value="Match Conceded / Forfeit">Match Conceded / Forfeit</option>
                <option value="DLS / VJD Method">DLS / VJD Method</option>
                <option value="Ahead on Run Rate">Ahead on Run Rate</option>
                <option value="Referee / Organizer Award">Referee / Organizer Award</option>
              </select>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => handleDeclareMidOverWinner(team1Name, customWinReason)}
                  className="py-3 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                >
                  🏆 {team1Name} Wins Now
                </button>
                <button
                  onClick={() => handleDeclareMidOverWinner(team2Name, customWinReason)}
                  className="py-3 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                >
                  🏆 {team2Name} Wins Now
                </button>
              </div>
            </div>

            {/* 3. SPONSOR & UPI SETTINGS */}
            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-400 mb-1">
                  Local Sponsor Name (Optional)
                </label>
                <input
                  type="text"
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="e.g., Balaji Sports Academy"
                  className="w-full px-3 py-2 rounded-xl bg-[#090e1a] border border-slate-700 text-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-400 mb-1">
                  UPI / Tip Link (Optional)
                </label>
                <input
                  type="url"
                  value={upiTipLink}
                  onChange={(e) => setUpiTipLink(e.target.value)}
                  placeholder="https://rzp.io/l/your-upi"
                  className="w-full px-3 py-2 rounded-xl bg-[#090e1a] border border-slate-700 text-white"
                />
              </div>
            </div>

            <button
              onClick={() => setShowRulesModal(false)}
              className="mt-4 w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* SCANNABLE QR CODE MODAL FOR PHONE PDF                                */}
      {/* ==================================================================== */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0e1525] border border-slate-700 rounded-3xl max-w-sm w-full p-6 text-center text-white shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-black uppercase text-emerald-400">
                Scan QR For Live / PDF
              </span>
              <button
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex justify-center my-4">
              <ScannableQrSvg value={scannableQrLink} size={200} />
            </div>
            <input
              type="url"
              value={publicShareUrl}
              onChange={(e) => setPublicShareUrl(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#090e1a] border border-slate-700 text-xs text-slate-200 mb-3"
            />
            <button
              onClick={async () => {
                let copied = false;
                try {
                  if (navigator.clipboard && navigator.clipboard.writeText) {
                    await navigator.clipboard.writeText(scannableQrLink);
                    copied = true;
                  }
                } catch {
                  // Fallback for sandboxed iframe permissions policy
                }
                if (!copied) {
                  try {
                    const ta = document.createElement('textarea');
                    ta.value = scannableQrLink;
                    ta.style.position = 'fixed';
                    ta.style.opacity = '0';
                    document.body.appendChild(ta);
                    ta.focus();
                    ta.select();
                    copied = document.execCommand('copy');
                    document.body.removeChild(ta);
                  } catch {
                    copied = false;
                  }
                }
                showToast(copied ? 'Live URL copied!' : 'Select & copy the link above');
              }}
              className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs cursor-pointer"
            >
              Copy Share Link
            </button>
          </div>
        </div>
      )}
    </div>
  );
}