    // The portal's theme, light or dark, and its switch: src/site.ts puts this file into the head of each page it writes,
    // so the theme is set before the page is first drawn. It follows the reader's system until they press the switch
    // (.theme-switch). Their choice holds on every page of the portal, in tabs already open too; choosing the system's
    // own theme again forgets it, and the portal follows the system once more. After a change the window gets a
    // "themechange" event, for what the CSS variables don't reach (the dashboard's charts).
    (function () {
      const KEY = 'simpright-portal-theme';
      const ICONS = {
        light: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
        dark: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>'
      };
      const root = document.documentElement;
      const systemLight = matchMedia('(prefers-color-scheme: light)');
      const systemTheme = () => (systemLight.matches ? 'light' : 'dark');
      const other = (theme) => (theme === 'dark' ? 'light' : 'dark');

      // The reader's choice, null without one. Where the browser keeps no storage, it lasts as long as the page.
      let choice = null;
      function readChoice() {
        try {
          const stored = localStorage.getItem(KEY);
          choice = stored === 'light' || stored === 'dark' ? stored : null;
        } catch { /* no storage */ }
      }
      function choose(theme) {
        choice = theme === systemTheme() ? null : theme;
        try {
          if (choice) localStorage.setItem(KEY, choice);
          else localStorage.removeItem(KEY);
        } catch { /* no storage */ }
        apply();
      }

      function apply() {
        const theme = choice ?? systemTheme();
        if (root.dataset.theme === theme) return;
        root.dataset.theme = theme;
        document.querySelectorAll('.theme-switch').forEach(draw);
        dispatchEvent(new Event('themechange'));
      }
      // The switch shows the theme it leads to.
      function draw(button) {
        const next = other(root.dataset.theme);
        button.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[next]}</svg>`;
        button.title = `Switch to the ${next} theme`;
        button.setAttribute('aria-label', button.title);
        button.hidden = false;
      }

      readChoice();
      apply();
      systemLight.addEventListener('change', apply);
      // Another tab's switch, and a page the browser kept in memory while the reader switched on the next one.
      const refresh = () => { readChoice(); apply(); };
      addEventListener('storage', refresh);
      addEventListener('pageshow', (event) => { if (event.persisted) refresh(); });
      document.addEventListener('DOMContentLoaded', () => document.querySelectorAll('.theme-switch').forEach((button) => {
        draw(button);
        button.addEventListener('click', () => choose(other(root.dataset.theme)));
      }));
    })();
