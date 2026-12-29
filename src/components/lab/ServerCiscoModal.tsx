import { focusDialog } from '../ui/District';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Activity,
  Cable,
  Network,
  Power,
  RotateCcw,
  Server,
  Terminal,
  X,
} from 'lucide-react';
import { soundEngine } from '../../audio/soundEngine';
import {
  executeCiscoIosCommand,
  getCiscoPrompt,
  type CiscoCliSessionState,
} from '../../engine/ciscoIosEngine';
import { broadcastCurrentRoomEnvironment } from '../../multiplayer/roomEnvSync';
import { useLabStore } from '../../store/useLabStore';
import { Button } from '../ui';

type CiscoTab = 'CLI' | 'FACEPLATE' | 'VLAN';

interface CliLine {
  id: number;
  text: string;
  tone?: 'prompt' | 'normal' | 'ok' | 'warn';
}

const INITIAL_CLI_BANNER: CliLine[] = [
  {
    id: 1,
    text: 'Cisco IOS Software, C2960X Software (C2960X-UNIVERSALK9-M), Version 15.2(7)E8',
    tone: 'ok',
  },
  {
    id: 2,
    text: 'UNIKOM Lab Hardware Komputer · Rack-01 42U Core Switch Console (9600 8N1)',
    tone: 'normal',
  },
  {
    id: 3,
    text: 'Ketik "?" untuk bantuan, "enable" lalu "conf t" untuk mulai konfigurasi Cisco IOS.',
    tone: 'normal',
  },
];

const QUICK_CLI_COMMANDS: readonly { label: string; cmd: string }[] = [
  { label: 'enable', cmd: 'enable' },
  { label: 'conf t', cmd: 'conf t' },
  { label: 'sh ip int br', cmd: 'sh ip int br' },
  { label: 'sh vlan br', cmd: 'sh vlan br' },
  { label: 'int fa0/1', cmd: 'int fa0/1' },
  { label: 'int gi0/1', cmd: 'int gi0/1' },
  { label: 'shut', cmd: 'shutdown' },
  { label: 'no shut', cmd: 'no shutdown' },
  { label: 'ping 8.8.8.8', cmd: 'ping 8.8.8.8' },
  { label: 'sh run', cmd: 'sh run' },
  { label: 'wr', cmd: 'wr' },
  { label: '?', cmd: '?' },
];

export function ServerCiscoModal() {
  const open = useLabStore((s) => s.serverCiscoModalOpen);
  const config = useLabStore((s) => s.ciscoSwitchConfig);
  const labNetworkOnline = useLabStore((s) => s.labNetworkOnline);
  const setServerCiscoModalOpen = useLabStore((s) => s.setServerCiscoModalOpen);
  const setCiscoSwitchConfig = useLabStore((s) => s.setCiscoSwitchConfig);
  const setLabNetworkOnline = useLabStore((s) => s.setLabNetworkOnline);
  const updateCiscoPort = useLabStore((s) => s.updateCiscoPort);
  const addCiscoVlan = useLabStore((s) => s.addCiscoVlan);
  const resetCiscoSwitchConfig = useLabStore((s) => s.resetCiscoSwitchConfig);

  const [activeTab, setActiveTab] = useState<CiscoTab>('CLI');
  const [session, setSession] = useState<CiscoCliSessionState>({
    mode: 'USER_EXEC',
    selectedPorts: [],
    selectedVlanId: null,
  });
  const [lines, setLines] = useState<CliLine[]>(INITIAL_CLI_BANNER);
  const [cliInput, setCliInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [selectedPortId, setSelectedPortId] = useState<string>('Fa0/1');
  const [newVlanId, setNewVlanId] = useState('40');
  const [newVlanName, setNewVlanName] = useState('LAB-CISCO');
  const [pingOutput, setPingOutput] = useState<string[]>([]);

  const lineSeqRef = useRef(10);
  const cliEndRef = useRef<HTMLDivElement | null>(null);
  const cliInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || activeTab !== 'CLI') return;
    if (typeof cliEndRef.current?.scrollIntoView === 'function') {
      cliEndRef.current.scrollIntoView({ block: 'end' });
    }
    cliInputRef.current?.focus();
  }, [open, activeTab, lines.length]);

  if (!open) return null;

  const prompt = getCiscoPrompt(config, session);
  const faPorts = config.ports.filter((p) => p.id.startsWith('Fa0/'));
  const giPorts = config.ports.filter((p) => p.id.startsWith('Gi0/'));
  const selectedPort = config.ports.find((p) => p.id === selectedPortId) ?? config.ports[0];

  const activeUpCount = config.ports.filter((p) =>
    p.id === 'Gi0/1' ? p.adminUp && labNetworkOnline : p.adminUp
  ).length;
  const wanOnline = Boolean(config.ports.find((p) => p.id === 'Gi0/1')?.adminUp) && labNetworkOnline;

  const runCliCommand = (rawCmd: string) => {
    const clean = rawCmd.trim();
    const res = executeCiscoIosCommand(clean, config, session, labNetworkOnline);

    if (res.clearScreen) {
      setLines([]);
    } else {
      const appended: CliLine[] = [
        {
          id: ++lineSeqRef.current,
          text: `${prompt} ${clean}`,
          tone: 'prompt',
        },
        ...res.outputLines.map((text): CliLine => ({
          id: ++lineSeqRef.current,
          text,
          tone:
            text.startsWith('%') && (text.includes('Invalid') || text.includes('Incomplete') || text.includes('Bad'))
              ? 'warn'
              : text.includes('[OK]') || text.includes('100 percent') || text.includes('changed state to up')
                ? 'ok'
                : 'normal',
        })),
      ];
      setLines((prev) => [...prev, ...appended].slice(-140));
    }

    setCiscoSwitchConfig(res.nextConfig);
    setSession(res.nextSession);

    if (typeof res.nextLabNetworkOnline === 'boolean') {
      soundEngine.playRouterSwitch(res.nextLabNetworkOnline);
      setLabNetworkOnline(res.nextLabNetworkOnline);
      broadcastCurrentRoomEnvironment();
    } else {
      soundEngine.playKeyPress();
    }

    if (clean) {
      setCmdHistory((prev) => [clean, ...prev.slice(0, 29)]);
      setHistoryIndex(-1);
    }
    setCliInput('');
  };

  const handleCliSubmit = (e: FormEvent) => {
    e.preventDefault();
    runCliCommand(cliInput);
  };

  const handleCliKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdHistory.length === 0) return;
      const nextIdx = Math.min(cmdHistory.length - 1, historyIndex + 1);
      setHistoryIndex(nextIdx);
      setCliInput(cmdHistory[nextIdx] ?? '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex <= 0) {
        setHistoryIndex(-1);
        setCliInput('');
      } else {
        const nextIdx = historyIndex - 1;
        setHistoryIndex(nextIdx);
        setCliInput(cmdHistory[nextIdx] ?? '');
      }
    }
  };

  const handleTogglePort = (portId: string, currentUp: boolean) => {
    const nextUp = !currentUp;
    updateCiscoPort(portId, { adminUp: nextUp });
    if (portId === 'Gi0/1') {
      soundEngine.playRouterSwitch(nextUp);
      broadcastCurrentRoomEnvironment();
    } else {
      soundEngine.playKeyPress();
    }
  };

  const handleJumpPortToCli = (portId: string) => {
    soundEngine.playKeyPress();
    setSession({
      mode: 'IF_CONFIG',
      selectedPorts: [portId],
      selectedVlanId: null,
    });
    setLines((prev) => [
      ...prev,
      {
        id: ++lineSeqRef.current,
        text: `${config.hostname}(config)# interface ${portId}`,
        tone: 'prompt',
      },
    ]);
    setActiveTab('CLI');
  };

  const handleCreateVlan = (e: FormEvent) => {
    e.preventDefault();
    const parsedId = Number(newVlanId);
    if (!Number.isFinite(parsedId) || parsedId < 2 || parsedId > 4094) return;
    soundEngine.playKeyPress();
    addCiscoVlan(parsedId, newVlanName);
  };

  const handleDiagnosticPing = (target: string) => {
    soundEngine.playKeyPress();
    const res = executeCiscoIosCommand(
      `ping ${target}`,
      config,
      { mode: 'PRIV_EXEC', selectedPorts: [], selectedVlanId: null },
      labNetworkOnline
    );
    setPingOutput([`$ ping ${target}`, ...res.outputLines]);
  };

  const handleFactoryReset = () => {
    soundEngine.playRouterSwitch(true);
    resetCiscoSwitchConfig();
    broadcastCurrentRoomEnvironment();
    setSession({ mode: 'USER_EXEC', selectedPorts: [], selectedVlanId: null });
    setLines([
      ...INITIAL_CLI_BANNER,
      {
        id: ++lineSeqRef.current,
        text: '%SYS-5-RELOAD: Konfigurasi Cisco Switch dikembalikan ke default Lab UNIKOM.',
        tone: 'ok',
      },
    ]);
    setPingOutput([]);
  };

  return (
    <div
      ref={focusDialog}
      className="du-overlay app-ui"
      data-testid="server-cisco-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="server-cisco-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setServerCiscoModalOpen(false);
        }
      }}
    >
      <div className="du-sheet du-dark max-w-4xl">
        {/* Cisco Catalyst Rack Console Header */}
        <div className="du-sheet-title flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="size-9 rounded-[3px] bg-wayfinding border border-[#38BDF8]/60 flex items-center justify-center shrink-0">
              <Server className="w-5 h-5 text-[#7DD3FC]" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="server-cisco-title"
                  className="app-display text-[15px] sm:text-[16px] font-bold text-white leading-tight truncate"
                >
                  Cisco Catalyst 2960-X · {config.hostname}
                </h2>
                <span
                  data-testid="cisco-wan-badge"
                  className={`app-mono text-[10px] font-bold px-1.5 py-0.5 rounded-[2px] border ${
                    wanOnline
                      ? 'bg-[#052E16] border-[#22C55E] text-[#4ADE80]'
                      : 'bg-[#450A0A] border-[#EF4444] text-[#FCA5A5]'
                  }`}
                >
                  {wanOnline ? 'WAN Gi0/1 ONLINE' : 'WAN Gi0/1 SHUTDOWN'}
                </span>
              </div>
              <p className="app-mono text-[12px] text-[#94A3B8] truncate">
                Rack-01 (42U) · MGMT {config.managementIp} · {activeUpCount}/{config.ports.length} Port Aktif
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              variant="ghost"
              size="xs"
              onClick={handleFactoryReset}
              data-testid="cisco-reset-btn"
              className="text-[#94A3B8] hover:text-white hover:bg-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Reset Default</span>
            </Button>
            <button
              type="button"
              onClick={() => setServerCiscoModalOpen(false)}
              data-testid="close-server-cisco-btn"
              aria-label="Tutup console Cisco server"
              className="p-1.5 rounded-[2px] text-[#CBD5E1] hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-[#0F172A]/85 px-4 pt-2 border-b border-[#1E293B] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {(
            [
              { id: 'CLI', label: 'CLI Cisco IOS', icon: Terminal, testId: 'cisco-tab-cli' },
              { id: 'FACEPLATE', label: 'Switch 24-Port & Patch', icon: Cable, testId: 'cisco-tab-faceplate' },
              { id: 'VLAN', label: 'VLAN & Ping Lab', icon: Network, testId: 'cisco-tab-vlan' },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={tab.testId}
                onClick={() => {
                  soundEngine.playKeyPress();
                  setActiveTab(tab.id);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'border-[#38BDF8] text-[#7DD3FC] bg-[#0B1220]'
                    : 'border-transparent text-[#94A3B8] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Workspace Body */}
        <div className="flex-1 min-h-0 overflow-y-auto app-scroll p-3.5 sm:p-4">
          {activeTab === 'CLI' && (
            <div className="flex flex-col h-full min-h-[380px] gap-2.5">
              {/* Quick Cisco IOS Command Chips */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="app-mono text-[12px] text-[#94A3B8] mr-1">Perintah Cepat:</span>
                {QUICK_CLI_COMMANDS.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    data-testid={`cisco-quick-${q.label.replace(/[^a-z0-9]/gi, '_')}`}
                    onClick={() => runCliCommand(q.cmd)}
                    className="app-mono text-[12px] px-2 py-1 rounded-[2px] bg-[#1E293B] border border-[#334155] text-[#BAE6FD] hover:bg-[#0284C7] hover:text-white hover:border-[#38BDF8] transition-colors cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>

              {/* Cisco IOS Terminal Output */}
              <div
                data-testid="cisco-cli-output"
                onClick={() => cliInputRef.current?.focus()}
                className="flex-1 min-h-[260px] max-h-[42dvh] overflow-y-auto app-scroll rounded-[3px] bg-[#050A14] border border-[#1E3A5F] p-3 app-mono text-[13px] leading-relaxed select-text"
              >
                {lines.map((line) => (
                  <div
                    key={line.id}
                    className={`whitespace-pre-wrap break-words ${
                      line.tone === 'prompt'
                        ? 'text-[#38BDF8] font-bold'
                        : line.tone === 'ok'
                          ? 'text-[#4ADE80]'
                          : line.tone === 'warn'
                            ? 'text-traffic'
                            : 'text-[#E2E8F0]'
                    }`}
                  >
                    {line.text || '\u00A0'}
                  </div>
                ))}
                <div ref={cliEndRef} />
              </div>

              {/* Prompt Input Line */}
              <form
                onSubmit={handleCliSubmit}
                className="flex items-center gap-2 rounded-[3px] bg-[#050A14] border border-[#38BDF8]/70 px-3 py-2"
              >
                <span
                  data-testid="cisco-cli-prompt"
                  className="app-mono text-[12.5px] font-bold text-[#38BDF8] shrink-0"
                >
                  {prompt}
                </span>
                <input
                  ref={cliInputRef}
                  type="text"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  onKeyDown={handleCliKeyDown}
                  placeholder='Ketik perintah Cisco IOS (contoh: enable, conf t, int fa0/1, shut)...'
                  data-testid="cisco-cli-input"
                  autoComplete="off"
                  spellCheck={false}
                  className="flex-1 bg-transparent app-mono text-[12.5px] text-white placeholder:text-[#94A3B8] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8] rounded-[2px] min-w-0"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="xs"
                  data-testid="cisco-cli-send-btn"
                  className="bg-[#0284C7] hover:bg-[#0369A1] border-[#0284C7] shrink-0"
                >
                  Enter
                </Button>
              </form>
            </div>
          )}

          {activeTab === 'FACEPLATE' && (
            <div className="space-y-4">
              {/* Realistic 19-inch Cisco Catalyst 2960-X Front Panel */}
              <div className="rounded-[4px] bg-[#1E2430] border-2 border-[#475569] p-3.5 shadow-inner overflow-x-auto">
                <div className="min-w-[660px]">
                  <div className="flex items-center justify-between text-[12px] app-mono text-[#94A3B8] mb-2.5 pb-1.5 border-b border-[#334155]">
                    <span className="font-bold text-[#38BDF8] tracking-wider">
                      CISCO CATALYST 2960-X · 24P + 2x10G SFP+ ({config.hostname})
                    </span>
                    <span className="inline-flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-[#22C55E]" /> Port UP
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-[#38BDF8]" /> Uplink SFP+
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="size-2 rounded-full bg-[#475569]" /> Shutdown
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Left Status LEDs */}
                    <div className="flex flex-col gap-1.5 pr-2 border-r border-[#334155] shrink-0">
                      {[
                        { label: 'SYST', on: true, color: 'bg-[#22C55E]' },
                        { label: 'WAN', on: wanOnline, color: wanOnline ? 'bg-[#38BDF8]' : 'bg-[#EF4444]' },
                        { label: 'STAT', on: true, color: 'bg-[#22C55E]' },
                      ].map((led) => (
                        <div key={led.label} className="flex items-center gap-1.5 app-mono text-[9.5px] text-[#CBD5E1]">
                          <span className={`size-2 rounded-full ${led.color}`} />
                          <span>{led.label}</span>
                        </div>
                      ))}
                    </div>

                    {/* 24 RJ-45 FastEthernet Ports (2 rows x 12 columns) */}
                    <div className="grid grid-cols-12 gap-1.5 flex-1">
                      {faPorts.map((port) => {
                        const isSelected = selectedPort.id === port.id;
                        return (
                          <button
                            key={port.id}
                            type="button"
                            data-testid={`cisco-faceplate-port-${port.id}`}
                            onClick={() => {
                              soundEngine.playKeyPress();
                              setSelectedPortId(port.id);
                            }}
                            title={`${port.id} · ${port.connectedDevice ?? 'Kosong'} · VLAN ${port.vlanId}`}
                            className={`flex flex-col items-center justify-center rounded-[2px] p-1 border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-[#0C4A6E] border-[#38BDF8] ring-1 ring-[#38BDF8]'
                                : 'bg-[#0F172A] border-[#334155] hover:border-[#64748B]'
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full mb-1 ${
                                port.adminUp ? 'bg-[#22C55E]' : 'bg-[#475569]'
                              }`}
                            />
                            <span className="w-5 h-3.5 rounded-[1px] bg-[#020617] border border-[#475569] flex items-center justify-center">
                              <span
                                className={`w-2.5 h-1 rounded-xs ${
                                  port.adminUp && port.connectedDevice ? 'bg-traffic' : 'bg-[#1E293B]'
                                }`}
                              />
                            </span>
                            <span className="app-mono text-[9px] text-[#CBD5E1] mt-0.5 leading-none">
                              {port.id.replace('Fa0/', '')}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Right SFP+ Uplinks & Light-Blue Console Port */}
                    <div className="flex items-center gap-2 pl-2 border-l border-[#334155] shrink-0">
                      <div className="flex flex-col gap-1.5">
                        {giPorts.map((port) => {
                          const isUp =
                            port.id === 'Gi0/1' ? port.adminUp && labNetworkOnline : port.adminUp;
                          const isSelected = selectedPort.id === port.id;
                          return (
                            <button
                              key={port.id}
                              type="button"
                              data-testid={`cisco-faceplate-port-${port.id}`}
                              onClick={() => {
                                soundEngine.playKeyPress();
                                setSelectedPortId(port.id);
                              }}
                              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-[2px] border cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0C4A6E] border-[#38BDF8]'
                                  : 'bg-[#0F172A] border-[#475569] hover:border-[#94A3B8]'
                              }`}
                            >
                              <span
                                className={`size-2 rounded-full ${
                                  isUp ? 'bg-[#38BDF8]' : 'bg-[#EF4444]'
                                }`}
                              />
                              <span className="app-mono text-[10px] font-bold text-white">
                                {port.id}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-col items-center px-1.5 py-1 rounded-[2px] bg-[#0284C7]/25 border border-[#38BDF8]">
                        <span className="w-5 h-4 rounded-[1px] bg-[#020617] border border-[#38BDF8]" />
                        <span className="app-mono text-[8.5px] font-bold text-[#7DD3FC] mt-1">
                          CONSOLE
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Selected Port Inspector & Live Controls */}
              {selectedPort && (() => {
                const effectiveUp =
                  selectedPort.id === 'Gi0/1'
                    ? selectedPort.adminUp && labNetworkOnline
                    : selectedPort.adminUp;
                return (
                  <div
                    data-testid="cisco-port-inspector"
                    className="rounded-[4px] bg-[#0F172A] border border-[#1E3A5F] p-3.5 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#1E293B]">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="app-mono text-[15px] font-bold text-[#38BDF8]">
                            Interface {selectedPort.id}
                          </span>
                          <span
                            data-testid="cisco-port-status-badge"
                            className={`app-mono text-[12px] font-bold px-2 py-0.5 rounded-[2px] ${
                              effectiveUp
                                ? 'bg-[#052E16] text-[#4ADE80] border border-[#22C55E]'
                                : 'bg-[#450A0A] text-[#FCA5A5] border border-[#EF4444]'
                            }`}
                          >
                            {effectiveUp ? 'UP / CONNECTED' : 'SHUTDOWN (ADMIN DOWN)'}
                          </span>
                        </div>
                        <div className="text-[13px] text-[#94A3B8] mt-0.5">
                          Perangkat Terhubung:{' '}
                          <strong className="text-white">
                            {selectedPort.connectedDevice ?? 'Belum terpasang kabel LAN'}
                          </strong>{' '}
                          · MAC <span className="app-mono">{selectedPort.macAddress}</span> ·{' '}
                          {selectedPort.speed}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          data-testid="cisco-port-toggle-btn"
                          onClick={() => handleTogglePort(selectedPort.id, effectiveUp)}
                          className={
                            effectiveUp
                              ? 'bg-[#B91C1C] hover:bg-[#991B1B] border-[#B91C1C]'
                              : 'bg-[#15803D] hover:bg-[#166534] border-[#15803D]'
                          }
                        >
                          <Power className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{effectiveUp ? 'Shutdown Port' : 'No Shutdown (Aktifkan)'}</span>
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleJumpPortToCli(selectedPort.id)}
                          data-testid="cisco-port-open-cli-btn"
                        >
                          <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit di CLI</span>
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[12px] font-semibold text-[#94A3B8] mb-1">
                          Switchport Mode
                        </label>
                        <select
                          value={selectedPort.mode}
                          data-testid="cisco-port-mode-select"
                          onChange={(e) => {
                            soundEngine.playKeyPress();
                            updateCiscoPort(selectedPort.id, {
                              mode: e.target.value as 'access' | 'trunk',
                            });
                          }}
                          className="w-full rounded-[2px] bg-[#050A14] border border-[#334155] px-2.5 py-1.5 text-[12.5px] text-white focus:outline-none focus:border-[#38BDF8]"
                        >
                          <option value="access">Access (Workstation / Server)</option>
                          <option value="trunk">Trunk (802.1Q Uplink)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-semibold text-[#94A3B8] mb-1">
                          Access VLAN
                        </label>
                        <select
                          value={selectedPort.vlanId}
                          disabled={selectedPort.mode === 'trunk'}
                          data-testid="cisco-port-vlan-select"
                          onChange={(e) => {
                            soundEngine.playKeyPress();
                            updateCiscoPort(selectedPort.id, { vlanId: Number(e.target.value) });
                          }}
                          className="w-full rounded-[2px] bg-[#050A14] border border-[#334155] px-2.5 py-1.5 text-[12.5px] text-white disabled:opacity-45 focus:outline-none focus:border-[#38BDF8]"
                        >
                          {config.vlans.map((v) => (
                            <option key={v.id} value={v.id}>
                              VLAN {v.id} ({v.name})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[12px] font-semibold text-[#94A3B8] mb-1">
                          Description
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={selectedPort.description}
                          data-testid="cisco-port-desc-input"
                          onChange={(e) =>
                            updateCiscoPort(selectedPort.id, { description: e.target.value })
                          }
                          className="w-full rounded-[2px] bg-[#050A14] border border-[#334155] px-2.5 py-1.5 text-[12.5px] app-mono text-[#BAE6FD] focus:outline-none focus:border-[#38BDF8]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {activeTab === 'VLAN' && (
            <div className="space-y-4">
              {/* Create VLAN Form */}
              <form
                onSubmit={handleCreateVlan}
                className="rounded-[4px] bg-[#0F172A] border border-[#1E3A5F] p-3 flex flex-wrap items-end gap-2.5"
              >
                <div className="w-28">
                  <label className="block text-[12px] font-semibold text-[#94A3B8] mb-1">
                    VLAN ID
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={4094}
                    value={newVlanId}
                    onChange={(e) => setNewVlanId(e.target.value)}
                    data-testid="cisco-vlan-id-input"
                    className="w-full rounded-[2px] bg-[#050A14] border border-[#334155] px-2.5 py-1.5 text-[12.5px] app-mono text-white focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
                <div className="flex-1 min-w-[160px]">
                  <label className="block text-[12px] font-semibold text-[#94A3B8] mb-1">
                    Nama VLAN
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={newVlanName}
                    onChange={(e) => setNewVlanName(e.target.value)}
                    data-testid="cisco-vlan-name-input"
                    className="w-full rounded-[2px] bg-[#050A14] border border-[#334155] px-2.5 py-1.5 text-[12.5px] app-mono text-white focus:outline-none focus:border-[#38BDF8]"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  data-testid="cisco-add-vlan-btn"
                  className="bg-[#0284C7] hover:bg-[#0369A1] border-[#0284C7]"
                >
                  Tambah VLAN
                </Button>
              </form>

              {/* VLAN Membership Table */}
              <div className="overflow-x-auto rounded-[4px] border border-[#1E3A5F]">
                <table className="w-full border-collapse text-[13px] app-mono">
                  <thead>
                    <tr className="bg-[#0F172A] text-[#7DD3FC] border-b border-[#1E3A5F]">
                      <th className="py-2 px-3 text-left">VLAN</th>
                      <th className="py-2 px-3 text-left">Nama</th>
                      <th className="py-2 px-3 text-left">Status</th>
                      <th className="py-2 px-3 text-left">Port Anggota</th>
                    </tr>
                  </thead>
                  <tbody>
                    {config.vlans.map((v) => {
                      const members = config.ports
                        .filter((p) => p.mode === 'access' && p.vlanId === v.id)
                        .map((p) => p.id)
                        .join(', ');
                      return (
                        <tr key={v.id} className="border-b border-[#1E293B] bg-[#050A14]">
                          <td className="py-2 px-3 font-bold text-[#38BDF8]">{v.id}</td>
                          <td className="py-2 px-3 text-white">{v.name}</td>
                          <td className="py-2 px-3 text-[#4ADE80]">{v.status}</td>
                          <td className="py-2 px-3 text-[#94A3B8]">{members || '-'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Quick ICMP Ping Diagnostics */}
              <div className="rounded-[4px] bg-[#0F172A] border border-[#1E3A5F] p-3 space-y-2.5">
                <div className="flex items-center gap-2 text-[13px] font-bold text-[#7DD3FC]">
                  <Activity className="w-4 h-4" aria-hidden="true" />
                  <span>Uji Koneksi (ICMP Ping Diagnostics)</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'Ping 8.8.8.8 (Internet)', target: '8.8.8.8' },
                    { label: 'Ping 10.10.42.1 (LAB-SRV-01)', target: '10.10.42.1' },
                    { label: 'Ping PC-01 (Fa0/1)', target: 'pc-01' },
                    { label: 'Ping Gateway (Gi0/1)', target: config.defaultGateway },
                  ].map((item) => (
                    <Button
                      key={item.target}
                      variant="secondary"
                      size="xs"
                      data-testid={`cisco-ping-${item.target.replace(/[^a-z0-9]/gi, '_')}`}
                      onClick={() => handleDiagnosticPing(item.target)}
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
                {pingOutput.length > 0 && (
                  <pre
                    data-testid="cisco-ping-output"
                    className="rounded-[3px] bg-[#050A14] border border-[#1E293B] p-2.5 app-mono text-[13px] text-[#BAE6FD] whitespace-pre-wrap"
                  >
                    {pingOutput.join('\n')}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 bg-[#0F172A] border-t border-[#1E293B] flex items-center justify-between gap-2 shrink-0">
          <span className="app-mono text-[12px] text-[#94A3B8]">
            Perubahan port langsung memengaruhi lampu LED Rack 42U &amp; koneksi jaringan lab · ESC untuk tutup
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setServerCiscoModalOpen(false)}
          >
            Tutup Console
          </Button>
        </div>
      </div>
    </div>
  );
}
