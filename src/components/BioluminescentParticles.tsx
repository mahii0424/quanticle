import React, { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  size: number;
  baseSpeedX: number;
  baseSpeedY: number;
  speedX: number;
  speedY: number;
  brightness: number;
  depth: number; // 1 = foreground, 2 = midground, 3 = background
}

export default function BioluminescentParticles() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });

  // Check if particles should be suppressed (data-light mode or reduced motion)
  const prefersReducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dataLightMode = typeof window !== 'undefined' && document.documentElement.classList.contains('data-light');

  useEffect(() => {
    // Don't animate if reduced motion or data-light mode is active
    if (prefersReducedMotion || dataLightMode) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let particles: Particle[] = [];
    const particleCount = 120;

    const resizeCanvas = () => {
      canvas.width = canvas.parentElement?.clientWidth || window.innerWidth;
      canvas.height = canvas.parentElement?.clientHeight || window.innerHeight;
    };

    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);

    // Initialize particles
    for (let i = 0; i < particleCount; i++) {
      const depth = Math.random() < 0.2 ? 1 : Math.random() < 0.5 ? 2 : 3;
      // Closer particles are larger and move faster
      const size = depth === 1 ? Math.random() * 2 + 1.5 : depth === 2 ? Math.random() * 1.5 + 0.8 : Math.random() * 0.8 + 0.3;
      const baseSpeedX = (Math.random() - 0.5) * (4 - depth) * 0.08;
      const baseSpeedY = -Math.random() * (4 - depth) * 0.12 - 0.05; // generally drifts up slowly like plankton

      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size,
        baseSpeedX,
        baseSpeedY,
        speedX: baseSpeedX,
        speedY: baseSpeedY,
        brightness: Math.random() * 0.5 + 0.4,
        depth,
      });
    }

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouseRef.current.x = e.clientX - rect.left;
      mouseRef.current.y = e.clientY - rect.top;
      mouseRef.current.active = true;
    };

    const handleMouseLeave = () => {
      mouseRef.current.active = false;
    };

    window.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseleave", handleMouseLeave);

    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const mouse = mouseRef.current;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Fluid displacement if mouse is nearby
        if (mouse.active) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          const influenceRange = 100 * (4 - p.depth); // foreground particles perturbed more

          if (dist < influenceRange) {
            const force = (influenceRange - dist) / influenceRange;
            // Push away
            const angle = Math.atan2(dy, dx);
            const forceX = Math.cos(angle) * force * (4 - p.depth) * 0.5;
            const forceY = Math.sin(angle) * force * (4 - p.depth) * 0.5;
            
            p.speedX += forceX;
            p.speedY += forceY;
          }
        }

        // Apply friction to mouse forces
        p.speedX += (p.baseSpeedX - p.speedX) * 0.05;
        p.speedY += (p.baseSpeedY - p.speedY) * 0.05;

        // Move particle
        p.x += p.speedX;
        p.y += p.speedY;

        // Wrap around screens
        if (p.x < 0) p.x = canvas.width;
        if (p.x > canvas.width) p.x = 0;
        if (p.y < 0) p.y = canvas.height;
        if (p.y > canvas.height) p.y = canvas.height;

        // Micro-shimmer effect
        p.brightness += (Math.random() - 0.5) * 0.03;
        if (p.brightness < 0.2) p.brightness = 0.2;
        if (p.brightness > 1) p.brightness = 1;

        // Draw bioluminescent particle with glowing aura
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 3);
        const tealColor = `rgba(139, 92, 246, ${p.brightness * (p.depth === 1 ? 0.8 : p.depth === 2 ? 0.6 : 0.3)})`;
        const blueColor = `rgba(196, 181, 253, ${p.brightness * (p.depth === 1 ? 0.6 : p.depth === 2 ? 0.4 : 0.2)})`;
        
        gradient.addColorStop(0, p.depth === 1 ? tealColor : blueColor);
        gradient.addColorStop(0.3, p.depth === 1 ? `rgba(139, 92, 246, ${p.brightness * 0.3})` : `rgba(196, 181, 253, ${p.brightness * 0.2})`);
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 4, 0, Math.PI * 2);
        ctx.fill();

        // Draw core particle
        ctx.fillStyle = p.depth === 1 ? `rgba(196, 181, 253, ${p.brightness})` : `rgba(139, 92, 246, ${p.brightness * 0.9})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      animationFrameId = requestAnimationFrame(animate);
    };

    animate();

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      window.removeEventListener("mousemove", handleMouseMove);
      if (canvas) {
        canvas.removeEventListener("mouseleave", handleMouseLeave);
      }
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  // Don't render canvas element at all if suppressed
  if (prefersReducedMotion || dataLightMode) return null;

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none mix-blend-screen opacity-70 z-0"
    />
  );
}
