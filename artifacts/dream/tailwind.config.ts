// Dream design tokens. Values live as CSS variables in src/index.css so the
// invite and onboarding pages can override the accent per event.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: 'var(--paper)', 2: 'var(--paper-2)', 3: 'var(--paper-3)' },
        ink: { DEFAULT: 'var(--ink)', 2: 'var(--ink-2)', muted: 'var(--ink-muted)' },
        line: { DEFAULT: 'var(--line)', strong: 'var(--line-strong)' },
        accent: { DEFAULT: 'var(--accent)', soft: 'var(--accent-soft)', foreground: 'var(--accent-ink)' },
        espresso: 'var(--espresso)',
        success: 'var(--success)',
        surface: 'var(--card-surface)',
      },
      fontFamily: {
        display: ['Newsreader', 'Georgia', 'serif'],
      },
      borderRadius: { card: '20px', 'card-lg': '24px', input: '12px' },
      boxShadow: { paper: 'var(--shadow-paper)' },
      maxWidth: { content: '1440px' },
    },
  },
};
