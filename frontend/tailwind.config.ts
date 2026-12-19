import type { Config } from 'tailwindcss';
export default {
  darkMode: 'class',
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'hsl(var(--bg))', surface: 'hsl(var(--surface))', line: 'hsl(var(--line))',
        ink: 'hsl(var(--ink))', mute: 'hsl(var(--mute))', accent: 'hsl(var(--accent))', 'accent-ink': 'hsl(var(--accent-ink))',
        danger: 'hsl(var(--danger))',
      },
      fontFamily: { sans: ['var(--font-sans)', 'system-ui', 'sans-serif'] },
    },
  },
} satisfies Config;
