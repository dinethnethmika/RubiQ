import { useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, Cpu, ArrowRight, Layers } from 'lucide-react';
import RubiksCube from './RubiksCube'; 

export default function HomePage({ onNavigateToScanner }) {
  const [floatingCubes] = useState(() => Array.from({ length: 8 }, () => ({
    style: {
      width: Math.floor(Math.random() * 60) + 30,
      height: Math.floor(Math.random() * 60) + 30,
      top: `${Math.random() * 90}%`,
      left: `${Math.random() * 90}%`,
    },
    duration: Math.random() * 6 + 6,
  })));

  return (
    <div className="relative min-h-screen bg-black text-white selection:bg-cyan-500 selection:text-black overflow-hidden font-sans">
      
      {/* Dynamic Animated Glows */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-cyan-600/20 rounded-full blur-[140px] pointer-events-none" />
      <div className="absolute bottom-10 right-10 w-[400px] h-[400px] bg-blue-600/15 rounded-full blur-[120px] pointer-events-none" />

      {/* Floating Background Elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {floatingCubes.map(({ style, duration }, i) => (
          <motion.div
            key={i}
            className="absolute border border-neutral-800/80 bg-neutral-900/30 rounded-lg backdrop-blur-xs"
            style={style}
            animate={{
              y: [0, -30, 0],
              rotate: [0, 90, 180],
              opacity: [0.2, 0.5, 0.2],
            }}
            transition={{
              duration,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>

      <main className="relative z-10 max-w-6xl mx-auto px-6 pt-8 pb-16 text-center flex flex-col items-center">
        
        {/* The Interactive 3D Cube */}
        <motion.div
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, ease: "easeOut" }}
          className="relative z-40"
        >
          <RubiksCube />
        </motion.div>

        {/* RubiQ wordmark */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="inline-flex items-center text-2xl md:text-3xl font-black tracking-wide mb-4"
          role="img" aria-label="RubiQ"
        >
          <i className="mr-3 size-[.85em] rotate-12 rounded-[.2em] bg-[#46e6f5]" />
          RUBI<span className="text-[#46e6f5]">Q</span>
        </motion.div>

        {/* Hero Heading */}
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="text-4xl md:text-6xl lg:text-7xl font-extrabold tracking-tight max-w-4xl leading-tight"
        >
          Think less. <span className="inline-block bg-clip-text text-transparent bg-linear-to-r from-cyan-400 via-teal-300 to-blue-500">Solve smarter.</span>
        </motion.h1>

        {/* Description */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-4 text-neutral-400 max-w-2xl text-base md:text-lg leading-relaxed text-balance"
        >
          Scan all six faces of your Rubik’s Cube in any order. RubiQ reads the colors and shows you each turn in 3D.
        </motion.p>

        {/* Sleek Minimalist Rubik's Button */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.3 }}
          className="mt-6 relative z-50"
        >
          <button
            onClick={onNavigateToScanner}
            className="group relative flex items-center gap-4 px-8 py-4 md:px-10 md:py-5 rounded-2xl font-bold text-base md:text-lg text-white bg-neutral-900 border border-neutral-700 hover:border-cyan-500 transition-all duration-300 shadow-[0_0_20px_rgba(6,182,212,0.15)] hover:shadow-[0_0_40px_rgba(6,182,212,0.4)] cursor-pointer"
          >
            {/* Rotating 2x2 Colored Grid */}
            <div className="grid grid-cols-2 gap-[2px] w-5 h-5 group-hover:rotate-90 transition-transform duration-500 ease-in-out">
              <div className="bg-red-500 rounded-[2px] shadow-inner"></div>
              <div className="bg-blue-500 rounded-[2px] shadow-inner"></div>
              <div className="bg-yellow-400 rounded-[2px] shadow-inner"></div>
              <div className="bg-green-500 rounded-[2px] shadow-inner"></div>
            </div>
            
            <span className="tracking-wide">Scan & Solve Cube</span>
            
            <ArrowRight className="w-5 h-5 md:w-6 md:h-6 text-cyan-400 transition-transform duration-300 group-hover:translate-x-2" />
          </button>
        </motion.div>

        {import.meta.env.PROD && (
          <p className="mt-3 max-w-md text-sm text-neutral-400 text-balance">
            While you scan, RubiQ sends camera frames to its server to read the colors. RubiQ doesn’t save them.
          </p>
        )}

        {/* Features Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-16 md:mt-24 text-left w-full relative z-10">
          <FeatureCard
            icon={<Camera className="w-6 h-6 text-cyan-400" />}
            title="Real-Time Scanner"
            description="Point each side of your cube to your camera. Computer vision automatically detects colors and maps your cube state."
            delay={0.5}
          />
          <FeatureCard
            icon={<Cpu className="w-6 h-6 text-cyan-400" />}
            title="Kociemba Engine"
            description="RubiQ uses the Kociemba two-phase algorithm to find a solution for your cube."
            delay={0.6}
          />
          <FeatureCard
            icon={<Layers className="w-6 h-6 text-cyan-400" />}
            title="Step-by-Step 3D Guide"
            description="Follow interactive, visual 3D rotations so you can execute the algorithm turn-by-turn with total confidence."
            delay={0.7}
          />
        </div>

        <HowItWorks />
      </main>
    </div>
  );
}

function FeatureCard({ icon, title, description, delay }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay }}
      className="group"
    >
      {/* Keep the entrance delay on the wrapper so hover responds immediately. */}
      <div className="h-full p-6 rounded-2xl bg-neutral-950/60 border border-neutral-800/80 backdrop-blur-sm
        transition-[translate,border-color] duration-150 ease-out motion-reduce:transition-none
        motion-safe:group-hover:-translate-y-[5px] group-hover:border-cyan-400/60">
        <div className="w-12 h-12 rounded-lg bg-neutral-900 flex items-center justify-center border border-neutral-800 mb-4">
          {icon}
        </div>
        <h3 className="text-xl font-bold text-white mb-2">{title}</h3>
        <p className="text-neutral-400 text-sm leading-relaxed">{description}</p>
      </div>
    </motion.div>
  );
}

const steps = [
  {
    title: 'Scan all six faces',
    detail: 'Show one face at a time, in any order. RubiQ captures each one automatically.',
  },
  {
    title: 'Check the colors',
    detail: <>Tap any sticker to correct its color, then tap <strong className="whitespace-nowrap font-semibold text-white">Confirm &amp; solve</strong>.</>,
  },
  {
    title: 'Follow the arrows',
    detail: 'Watch the 3D preview, then turn your cube one move at a time.',
  },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how-it-works" className="mt-14 md:mt-20 w-full">
      <h2 id="how-it-works" className="text-2xl md:text-3xl font-bold tracking-tight">How it works</h2>
      <ol className="mt-8 md:mt-10 md:-mx-3 grid md:grid-cols-3 text-left md:text-center">
        {steps.map(({ title, detail }, index) => (
          <li key={title} className="relative flex gap-4 pb-7 last:pb-0 md:pb-0 md:px-3 md:flex-col md:items-center
            after:absolute after:top-5 after:left-5 after:h-full after:w-px after:bg-cyan-400/30 last:after:hidden
            md:after:left-1/2 md:after:h-px md:after:w-full">
            <span aria-hidden="true" className="relative z-10 grid place-items-center size-10 shrink-0 rounded-full
              bg-[#061b20] border border-cyan-400/50 font-bold text-cyan-300">
              {index + 1}
            </span>
            <div>
              <h3 className="font-bold text-lg">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-neutral-400 md:max-w-[34ch] md:text-balance">{detail}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
