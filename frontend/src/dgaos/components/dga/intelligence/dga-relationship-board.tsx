'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
  useNodesState,
  type Connection,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Plus, Trash2, Pin, Maximize2 } from 'lucide-react';
import type { DGACase } from '@/lib/dga-types';
import {
  addHypothesisEdge,
  addHypothesisNote,
  deriveCanonicalBoardGraph,
  loadCaseBoardState,
  removeHypothesisEdge,
  removeHypothesisNote,
  saveCaseBoardState,
  updateNodePosition,
  type BoardNodeKind,
  type CaseBoardState,
} from '@/lib/dga-investigation-board';

interface DgaRelationshipBoardProps {
  docket: DGACase;
  interviews?: Array<{
    id: string;
    caseId?: string;
    personId: string;
    supportingRecordIds: string[];
    recordedAt: string;
  }>;
  compact?: boolean;
  onExpand?: () => void;
}

function BureauPinNode({ data }: any) {
  const isHypothesis = data.kind === 'hypothesis_note';
  const kindColors: Record<BoardNodeKind, string> = {
    case: 'border-[#AC8C58] bg-[#2D1F2E] text-[#F4EDE2]',
    person: 'border-[#824858] bg-[#F4EDE2] text-[#251C29]',
    evidence: 'border-[#AC8C58] bg-[#F4EDE2] text-[#251C29]',
    document: 'border-[#C9B6A4] bg-[#EFE5D5] text-[#251C29]',
    trace: 'border-[#638174] bg-[#E9E2D4] text-[#182B29]',
    interview: 'border-[#543247] bg-[#F4EDE2] text-[#251C29]',
    hypothesis_note: 'border-dashed border-[#D6889B] bg-[#362535] text-[#F4EDE2]',
  };
  const cls = kindColors[data.kind as BoardNodeKind] || kindColors.evidence;

  return (
    <div
      className={`min-w-[175px] max-w-[230px] rounded-[4px] border-2 px-3 py-2 shadow-[0_6px_16px_rgba(0,0,0,0.45)] dga-font-ui ${cls}`}
    >
      <Handle type="target" position={Position.Left} className="!bg-[#AC8C58] !w-2 !h-2" />
      <div className="flex items-center justify-between gap-1.5 mb-1">
        <span className="text-[9.5px] font-mono uppercase tracking-wider opacity-80">
          {isHypothesis ? 'Hypothesis Note' : data.kind}
        </span>
        <span
          className={`w-2 h-2 rounded-full ${
            isHypothesis ? 'bg-[#D6889B]' : 'bg-[#AC8C58]'
          }`}
        />
      </div>
      <div className="text-[12px] font-bold leading-snug line-clamp-2">{data.title}</div>
      {data.subtitle && (
        <div className="text-[10.5px] opacity-80 mt-0.5 line-clamp-2 dga-font-records">
          {data.subtitle}
        </div>
      )}
      {data.badge && (
        <div className="mt-1.5 inline-block px-1.5 py-0.5 rounded-[2px] text-[9.5px] font-mono border border-current/25">
          {data.badge}
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!bg-[#AC8C58] !w-2 !h-2" />
    </div>
  );
}

const nodeTypes = { bureauPin: BureauPinNode };

export function DgaRelationshipBoard({
  docket,
  interviews = [],
  compact = false,
  onExpand,
}: DgaRelationshipBoardProps) {
  const canonicalGraph = useMemo(
    () => deriveCanonicalBoardGraph(docket, interviews),
    [docket, interviews]
  );

  const canonicalNodeIds = useMemo(
    () => new Set(canonicalGraph.nodes.map((n) => n.id)),
    [canonicalGraph]
  );

  const [boardState, setBoardState] = useState<CaseBoardState>(() =>
    loadCaseBoardState(docket.id, canonicalNodeIds)
  );
  const [fromNode, setFromNode] = useState('');
  const [toNode, setToNode] = useState('');
  const [hypLabel, setHypLabel] = useState('Suspected coordination');
  const [hypNotes, setHypNotes] = useState('');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');

  useEffect(() => {
    setBoardState(loadCaseBoardState(docket.id, canonicalNodeIds));
    setFromNode('');
    setToNode('');
  }, [docket.id, canonicalNodeIds]);

  const updateBoard = (next: CaseBoardState) => {
    setBoardState(next);
    saveCaseBoardState(docket.id, next);
  };

  const allBoardNodes = useMemo(() => {
    const noteNodes = boardState.notes.map((n) => ({
      id: n.id,
      kind: 'hypothesis_note' as BoardNodeKind,
      title: n.title,
      subtitle: n.body,
      badge: 'Unverified',
    }));
    return [...canonicalGraph.nodes, ...noteNodes];
  }, [canonicalGraph.nodes, boardState.notes]);

  const makeFlowNodes = (): Node[] =>
    allBoardNodes.map((n, index) => ({
      id: n.id,
      type: 'bureauPin',
      position: boardState.positions[n.id] || {
        x: 30 + (index % 3) * 260,
        y: 30 + Math.floor(index / 3) * 145,
      },
      data: n as unknown as Record<string, unknown>,
    }));

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(makeFlowNodes());

  useEffect(() => {
    setNodes(makeFlowNodes());
  }, [allBoardNodes]);

  const edges = useMemo(() => {
    const docEdges = canonicalGraph.documentedEdges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label,
      animated: false,
      deletable: false,
      markerEnd: { type: MarkerType.ArrowClosed, color: '#AC8C58' },
      style: { stroke: '#AC8C58', strokeWidth: 2 },
      labelStyle: { fill: '#F4EDE2', fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: '#251C29', fillOpacity: 0.95 },
    }));

    const hypEdges = boardState.hypotheses.map((h) => ({
      id: h.id,
      source: h.source,
      target: h.target,
      label: `Hypothesis: ${h.label}`,
      animated: false,
      deletable: true,
      markerEnd: { type: MarkerType.ArrowClosed, color: '#D6889B' },
      style: { stroke: '#D6889B', strokeWidth: 2, strokeDasharray: '6 4' },
      labelStyle: { fill: '#F4EDE2', fontSize: 10, fontWeight: 600 },
      labelBgStyle: { fill: '#543247', fillOpacity: 0.95 },
    }));

    return [...docEdges, ...hypEdges];
  }, [canonicalGraph.documentedEdges, boardState.hypotheses]);

  if (compact) {
    return (
      <div className="bg-[#251C29] border border-[#543247] rounded-[4px] overflow-hidden text-[#F4EDE2] dga-font-ui">
        <div className="px-3 py-2 bg-[#362535] border-b border-[#543247] flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#C9B6A4]">
            Investigation Board
          </span>
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              className="p-1 rounded-[3px] bg-[#251C29] hover:bg-[#543247] text-[#C9B6A4] hover:text-[#F4EDE2] cursor-pointer"
              title="Open full interactive Investigation Board"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="p-3 space-y-3">
          {/* Matte Cork/Plum Pinboard Preview */}
          <div className="relative h-44 rounded-[3px] bg-[#30232C] border border-[#543247] p-2.5 overflow-hidden">
            <div className="grid grid-cols-2 gap-2">
              {allBoardNodes.slice(0, 4).map((node) => (
                <div
                  key={node.id}
                  className="p-2 rounded-[2px] bg-[#F4EDE2] text-[#251C29] border border-[#C9B6A4] shadow-sm"
                >
                  <div className="flex items-center justify-between text-[9px] font-mono uppercase text-[#543247]">
                    <span>{node.kind === 'hypothesis_note' ? 'Theory' : node.kind}</span>
                    <Pin className="w-2.5 h-2.5 text-[#824858]" />
                  </div>
                  <div className="text-[11px] font-bold truncate mt-0.5">{node.title}</div>
                </div>
              ))}
            </div>
            {allBoardNodes.length === 0 && (
              <div className="h-full flex items-center justify-center text-[11px] text-[#C9B6A4]">
                No pinned dossier records yet.
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-[10.5px] font-mono">
            <span className="flex items-center gap-1.5 text-[#AC8C58]">
              <span className="w-4 h-0.5 bg-[#AC8C58] inline-block" />
              {canonicalGraph.documentedEdges.length} Documented
            </span>
            <span className="flex items-center gap-1.5 text-[#D6889B]">
              <span className="w-4 border-t-2 border-dashed border-[#D6889B] inline-block" />
              {boardState.hypotheses.length} Hypotheses
            </span>
          </div>

          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              className="w-full py-1.5 rounded-[3px] bg-[#543247] hover:bg-[#6A405A] border border-[#824858] text-[11.5px] font-semibold text-[#F4EDE2] cursor-pointer"
            >
              Open Full Relationship Board
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleConnect = (connection: Pick<Connection, 'source' | 'target'>) => {
    if (!connection.source || !connection.target) return;
    updateBoard(
      addHypothesisEdge(
        boardState,
        {
          source: connection.source,
          target: connection.target,
          label: hypLabel,
          notes: hypNotes,
        },
        canonicalNodeIds
      )
    );
  };

  const handleAddHypothesisForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromNode || !toNode || fromNode === toNode) return;
    updateBoard(
      addHypothesisEdge(
        boardState,
        { source: fromNode, target: toNode, label: hypLabel, notes: hypNotes },
        canonicalNodeIds
      )
    );
    setHypNotes('');
  };

  const handleAddTheoryNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    updateBoard(addHypothesisNote(boardState, { title: noteTitle, body: noteBody }));
    setNoteTitle('');
    setNoteBody('');
  };

  return (
    <div className="space-y-4 dga-font-ui text-[#251C29]">
      {/* Integrity Notice & Legend */}
      <div className="p-3 rounded-[3px] bg-[#251C29] text-[#F4EDE2] border border-[#543247] flex flex-wrap items-center justify-between gap-3 text-[11.5px]">
        <div>
          <strong className="text-[#AC8C58] mr-2">Interactive Investigation Board</strong>
          <span className="text-[#C9B6A4]">
            Hypotheses are investigative working notes and never modify canonical case facts.
          </span>
        </div>
        <div className="flex items-center gap-4 font-mono text-[10.5px]">
          <span className="flex items-center gap-1.5 text-[#AC8C58]">
            <span className="w-5 h-0.5 bg-[#AC8C58] inline-block" />
            Documented ({canonicalGraph.documentedEdges.length})
          </span>
          <span className="flex items-center gap-1.5 text-[#D6889B]">
            <span className="w-5 border-t-2 border-dashed border-[#D6889B] inline-block" />
            Unverified Hypothesis ({boardState.hypotheses.length})
          </span>
        </div>
      </div>

      {/* Interactive Node Canvas */}
      <div className="h-[420px] w-full rounded-[4px] border border-[#543247] bg-[#251C29] overflow-hidden">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onConnect={handleConnect}
          onNodeDragStop={(_evt, node) => {
            updateBoard(updateNodePosition(boardState, node.id, node.position));
          }}
          onEdgesDelete={(removed) => {
            let next = boardState;
            for (const edge of removed) {
              if (edge.id.startsWith('hyp:')) {
                next = removeHypothesisEdge(next, edge.id);
              }
            }
            updateBoard(next);
          }}
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.35}
          maxZoom={1.6}
        >
          <Background color="#543247" gap={22} />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {/* Hypothesis Link & Working Note Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleAddHypothesisForm}
          className="p-3.5 rounded-[3px] bg-[#EAE0D2] border border-[#C9B6A4] space-y-2.5 text-[12px]"
        >
          <div className="font-bold text-[#543247] uppercase tracking-wider text-[10.5px]">
            Pin Unverified Hypothesis Link
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-[#4E3D47]">From Record</span>
              <select
                value={fromNode}
                onChange={(e) => setFromNode(e.target.value)}
                className="mt-0.5 w-full rounded-[3px] bg-white border border-[#C9B6A4] px-2 py-1.5 text-[12px]"
              >
                <option value="">Select source...</option>
                {allBoardNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-[#4E3D47]">To Record</span>
              <select
                value={toNode}
                onChange={(e) => setToNode(e.target.value)}
                className="mt-0.5 w-full rounded-[3px] bg-white border border-[#C9B6A4] px-2 py-1.5 text-[12px]"
              >
                <option value="">Select target...</option>
                {allBoardNodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#4E3D47]">Hypothesis Label</span>
            <input
              type="text"
              maxLength={80}
              value={hypLabel}
              onChange={(e) => setHypLabel(e.target.value)}
              className="mt-0.5 w-full rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-[12px]"
            />
          </label>
          <button
            type="submit"
            disabled={!fromNode || !toNode || fromNode === toNode}
            className="px-3 py-1.5 rounded-[3px] bg-[#543247] hover:bg-[#6A405A] disabled:opacity-45 text-[#F4EDE2] text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Hypothesis Link</span>
          </button>
        </form>

        <form
          onSubmit={handleAddTheoryNote}
          className="p-3.5 rounded-[3px] bg-[#EAE0D2] border border-[#C9B6A4] space-y-2.5 text-[12px]"
        >
          <div className="font-bold text-[#543247] uppercase tracking-wider text-[10.5px]">
            Pin Working Theory Card
          </div>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#4E3D47]">Theory Heading</span>
            <input
              type="text"
              maxLength={80}
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="e.g., Alternate Transit Route"
              className="mt-0.5 w-full rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-[12px]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold text-[#4E3D47]">Working Notes</span>
            <input
              type="text"
              maxLength={280}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Unverified working hypothesis..."
              className="mt-0.5 w-full rounded-[3px] bg-white border border-[#C9B6A4] px-2.5 py-1.5 text-[12px]"
            />
          </label>
          <button
            type="submit"
            disabled={!noteTitle.trim() && !noteBody.trim()}
            className="px-3 py-1.5 rounded-[3px] bg-[#251C29] hover:bg-[#362535] disabled:opacity-45 text-[#F4EDE2] text-[11.5px] font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Pin className="w-3.5 h-3.5" />
            <span>Pin Theory Note</span>
          </button>
        </form>
      </div>

      {/* Active Hypotheses & Notes List */}
      {(boardState.hypotheses.length > 0 || boardState.notes.length > 0) && (
        <div className="p-3.5 rounded-[3px] bg-[#FBF6EE] border border-[#C9B6A4] space-y-2 text-[12px]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#543247]">
            Recorded Working Hypotheses &amp; Notes
          </div>
          {boardState.hypotheses.map((h) => {
            const srcTitle = allBoardNodes.find((n) => n.id === h.source)?.title || h.source;
            const tgtTitle = allBoardNodes.find((n) => n.id === h.target)?.title || h.target;
            return (
              <div
                key={h.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] bg-[#F4EDE2] border border-[#D4C3B0]"
              >
                <span>
                  <strong className="text-[#824858]">[Hypothesis]</strong> {srcTitle} → {tgtTitle}:{' '}
                  {h.label}
                </span>
                <button
                  type="button"
                  onClick={() => updateBoard(removeHypothesisEdge(boardState, h.id))}
                  aria-label={`Remove hypothesis ${h.label}`}
                  className="text-[#824858] hover:text-[#543247] p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
          {boardState.notes.map((n) => (
            <div
              key={n.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[2px] bg-[#F4EDE2] border border-dashed border-[#824858]"
            >
              <span>
                <strong className="text-[#543247]">[Theory Card]</strong> {n.title}
                {n.body ? ` — ${n.body}` : ''}
              </span>
              <button
                type="button"
                onClick={() => updateBoard(removeHypothesisNote(boardState, n.id))}
                aria-label={`Remove note ${n.title}`}
                className="text-[#824858] hover:text-[#543247] p-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
