import { useEffect } from 'react';
import { motion as Motion, useMotionValue, useSpring, useTransform } from 'framer-motion';

export default function RubiksCube() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const springConfig = { stiffness: 100, damping: 25 };
  const springX = useSpring(mouseX, springConfig);
  const springY = useSpring(mouseY, springConfig);
  const rotateX = useTransform(springY, [-1, 1], [120, -120]);
  const rotateY = useTransform(springX, [-1, 1], [-180, 180]);

  // The decorative cube on the home page follows the pointer.
  useEffect(() => {
    const handleMouseMove = (e) => {
      const normalizedX = (e.clientX / window.innerWidth) * 2 - 1;
      const normalizedY = (e.clientY / window.innerHeight) * 2 - 1;
      mouseX.set(normalizedX);
      mouseY.set(normalizedY);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [mouseX, mouseY]);

  const faces = [
    { name: 'front', color: 'bg-green-500', transform: 'translateZ(80px)' },
    { name: 'back', color: 'bg-blue-600', transform: 'rotateY(180deg) translateZ(80px)' },
    { name: 'right', color: 'bg-red-500', transform: 'rotateY(90deg) translateZ(80px)' },
    { name: 'left', color: 'bg-orange-500', transform: 'rotateY(-90deg) translateZ(80px)' },
    { name: 'top', color: 'bg-white', transform: 'rotateX(90deg) translateZ(80px)' },
    { name: 'bottom', color: 'bg-yellow-400', transform: 'rotateX(-90deg) translateZ(80px)' }
  ];

  return (
    <div className="w-40 h-40 mx-auto mb-6 mt-2 cursor-crosshair" style={{ perspective: '1200px' }}>
      <Motion.div
        className="w-full h-full relative"
        style={{ transformStyle: 'preserve-3d', rotateX: rotateX, rotateY: rotateY }}
      >
        {faces.map((face, index) => (
          <div key={index} className="absolute inset-0 grid grid-cols-3 grid-rows-3 gap-1 p-1 bg-black rounded-xl border border-neutral-900" style={{ transform: face.transform }}>
            {[...Array(9)].map((_, i) => (
              <div key={i} className={`w-full h-full rounded-sm ${face.color} shadow-[inset_0_0_15px_rgba(0,0,0,0.5)]`} />
            ))}
          </div>
        ))}
      </Motion.div>
    </div>
  );
}
