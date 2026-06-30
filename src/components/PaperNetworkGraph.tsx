import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Network, RefreshCw } from 'lucide-react';

interface NetworkNode {
  id: string;
  label: string;
  title: string;
  authors: string;
  year: number;
  group: number;
  keywords: string[];
}

interface NetworkEdge {
  source: string;
  target: string;
  weight: number;
  reason: string;
}

interface PaperNetworkGraphProps {
  accessToken: string;
  onSelectPaper?: (paperId: string) => void;
}

const NODE_COLORS = ['#00C2A8', '#7C3AED', '#EA580C', '#0EA5E9', '#D97706', '#10B981'];

export default function PaperNetworkGraph({ accessToken, onSelectPaper }: PaperNetworkGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nodes, setNodes] = useState<NetworkNode[]>([]);
  const [edges, setEdges] = useState<NetworkEdge[]>([]);
  const [loading, setLoading] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<NetworkNode | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number; vx: number; vy: number }>>({});
  const animFrameRef = useRef<number>(0);
  const [message, setMessage] = useState<string | null>(null);

  const fetchNetwork = async () => {
    setLoading(true);
    try {
      const resp = await fetch('/api/papers/network', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await resp.json();
      if (data.message) { setMessage(data.message); setNodes([]); setEdges([]); return; }
      setNodes(data.nodes || []);
      setEdges(data.edges || []);
      setMessage(null);
      const canvas = canvasRef.current;
      const W = canvas?.width || 600;
      const H = canvas?.height || 400;
      const newPos: typeof positions = {};
      data.nodes.forEach((n: NetworkNode, i: number) => {
        const angle = (i / data.nodes.length) * 2 * Math.PI;
        const r = Math.min(W, H) * 0.3;
        newPos[n.id] = { x: W / 2 + r * Math.cos(angle), y: H / 2 + r * Math.sin(angle), vx: 0, vy: 0 };
      });
      setPositions(newPos);
    } catch {
      setMessage('Failed to load paper network');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNetwork();
  }, []);

  // Force-directed simulation
  useEffect(() => {
    if (nodes.length < 2 || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let pos = { ...positions };

    const simulate = () => {
      const W = canvas.width;
      const H = canvas.height;

      nodes.forEach(n => {
        if (!pos[n.id]) return;
        let fx = 0, fy = 0;

        // Repulsion
        nodes.forEach(m => {
          if (m.id === n.id || !pos[m.id]) return;
          const dx = pos[n.id].x - pos[m.id].x;
          const dy = pos[n.id].y - pos[m.id].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const force = 3000 / (dist * dist);
          fx += (dx / dist) * force;
          fy += (dy / dist) * force;
        });

        // Attraction along edges
        edges.forEach(e => {
          const isEdge = e.source === n.id || e.target === n.id;
          if (!isEdge) return;
          const otherId = e.source === n.id ? e.target : e.source;
          if (!pos[otherId]) return;
          const dx = pos[otherId].x - pos[n.id].x;
          const dy = pos[otherId].y - pos[n.id].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const idealDist = 120 / e.weight;
          const force = (dist - idealDist) * 0.005;
          fx += (dx / dist) * force;
          fy += (dy / dist) * force;
        });

        // Center pull
        fx += (W / 2 - pos[n.id].x) * 0.001;
        fy += (H / 2 - pos[n.id].y) * 0.001;

        pos[n.id].vx = (pos[n.id].vx + fx) * 0.85;
        pos[n.id].vy = (pos[n.id].vy + fy) * 0.85;
        pos[n.id].x = Math.max(40, Math.min(W - 40, pos[n.id].x + pos[n.id].vx));
        pos[n.id].y = Math.max(40, Math.min(H - 40, pos[n.id].y + pos[n.id].vy));
      });

      // Draw
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#0a0e27';
      ctx.fillRect(0, 0, W, H);

      // Draw edges
      edges.forEach(e => {
        if (!pos[e.source] || !pos[e.target]) return;
        ctx.beginPath();
        ctx.moveTo(pos[e.source].x, pos[e.source].y);
        ctx.lineTo(pos[e.target].x, pos[e.target].y);
        ctx.strokeStyle = `rgba(0, 194, 168, ${Math.min(e.weight / 5, 0.6)})`;
        ctx.lineWidth = Math.max(0.5, e.weight * 0.4);
        ctx.stroke();
      });

      // Draw nodes
      nodes.forEach(n => {
        if (!pos[n.id]) return;
        const { x, y } = pos[n.id];
        const color = NODE_COLORS[n.group % NODE_COLORS.length];
        const isHovered = hoveredNode?.id === n.id;

        if (isHovered) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 15;
        }
        ctx.beginPath();
        ctx.arc(x, y, isHovered ? 12 : 8, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.fillStyle = isHovered ? '#ffffff' : 'rgba(255,255,255,0.7)';
        ctx.font = isHovered ? 'bold 10px monospace' : '9px monospace';
        ctx.textAlign = 'center';
        const label = n.label.length > 25 ? n.label.slice(0, 25) + '…' : n.label;
        ctx.fillText(label, x, y + 20);
      });

      setPositions({ ...pos });
      animFrameRef.current = requestAnimationFrame(simulate);
    };

    animFrameRef.current = requestAnimationFrame(simulate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [nodes, edges, hoveredNode]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const scaleX = (canvasRef.current?.width || 600) / rect.width;
    const scaleY = (canvasRef.current?.height || 400) / rect.height;
    const hovered = nodes.find(n => {
      const p = positions[n.id];
      if (!p) return false;
      return Math.sqrt((p.x - x / scaleX) ** 2 + (p.y - y / scaleY) ** 2) < 12;
    });
    setHoveredNode(hovered || null);
    if (canvasRef.current) canvasRef.current.style.cursor = hovered ? 'pointer' : 'default';
  }, [nodes, positions]);

  const handleClick = useCallback(() => {
    if (hoveredNode) onSelectPaper?.(hoveredNode.id);
  }, [hoveredNode, onSelectPaper]);

  return (
    <div className="relative bg-[#0a0e27] border border-[#2a3050] rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-[#2a3050]">
        <div className="flex items-center gap-2">
          <Network className="w-4 h-4 text-[#00C2A8]" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">Paper Network</span>
          <span className="text-[10px] text-gray-500 font-mono">{nodes.length} papers · {edges.length} connections</span>
        </div>
        <button onClick={fetchNetwork} className="text-gray-400 hover:text-[#00C2A8] transition-colors">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>
      {message ? (
        <div className="flex items-center justify-center h-48 text-xs text-gray-500">{message}</div>
      ) : loading ? (
        <div className="flex items-center justify-center h-48 text-xs text-gray-500 animate-pulse">Building network...</div>
      ) : (
        <div className="relative">
          <canvas
            ref={canvasRef}
            width={700}
            height={380}
            className="w-full"
            onMouseMove={handleMouseMove}
            onClick={handleClick}
          />
          {hoveredNode && (
            <div className="absolute top-2 left-2 bg-[#1a1f3a] border border-[#2a3050] rounded-lg p-2.5 max-w-[220px] pointer-events-none">
              <p className="text-xs font-bold text-white line-clamp-2">{hoveredNode.title}</p>
              <p className="text-[10px] text-gray-400 mt-0.5">{hoveredNode.authors?.split(',')[0]} et al. · {hoveredNode.year}</p>
              {hoveredNode.keywords?.length > 0 && (
                <p className="text-[10px] text-[#00C2A8] mt-1">{hoveredNode.keywords.slice(0, 5).join(', ')}</p>
              )}
              <p className="text-[10px] text-gray-500 mt-1">Click to view paper →</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
