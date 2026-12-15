// Generated from recipes/org-chart-explorer.mdx by npm run recipes:build
export const html = "<div style=\"display: grid; gap: 20px; max-width: 100%; min-width: 0;\">\n  <div style=\"display: grid; gap: 4px;\">\n    <span style=\"font: var(--md-sys-typescale-headline-small); color: var(--md-sys-color-on-surface);\">Meridian Robotics</span>\n    <span style=\"font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface-variant);\">People directory — 9 people across Engineering, Design and Finance</span>\n  </div>\n  <awc-search layout=\"docked\" trigger=\"bar\" full-width debounce=\"200\"\n    placeholder=\"Search people and roles\"\n    results-label=\"{count} people found\"\n    no-results-label=\"No one matches that search\">\n    <div slot=\"results\" data-results style=\"display: grid; gap: 2px; padding: 8px;\"></div>\n  </awc-search>\n  <awc-organization-chart selection-mode=\"single\" density=\"-2\"\n    label=\"Meridian Robotics reporting structure\"\n    style=\"--md-org-chart-node-min-width: 150px; --md-org-chart-node-max-width: 190px; width: 100%; max-width: 100%; min-width: 0;\">\n    <div slot=\"empty\">No people loaded.</div>\n  </awc-organization-chart>\n  <span style=\"font: var(--md-sys-typescale-body-small); color: var(--md-sys-color-on-surface-variant);\">The tree scrolls sideways when it outgrows the panel.</span>\n</div>\n<awc-side-sheet data-profile variant=\"modal\" headline=\"Profile\">\n  <div style=\"display: grid; gap: 20px;\">\n    <div style=\"display: flex; align-items: center; gap: 16px;\">\n      <span style=\"position: relative; display: inline-block;\">\n        <awc-avatar data-p-avatar size=\"large\"></awc-avatar>\n        <awc-badge data-p-badge></awc-badge>\n      </span>\n      <div style=\"display: grid; gap: 2px;\">\n        <span data-p-name style=\"font: var(--md-sys-typescale-title-medium); color: var(--md-sys-color-on-surface);\"></span>\n        <span data-p-title style=\"font: var(--md-sys-typescale-body-medium); color: var(--md-sys-color-on-surface-variant);\"></span>\n        <span data-p-reports style=\"font: var(--md-sys-typescale-label-medium); color: var(--md-sys-color-on-surface-variant);\"></span>\n      </div>\n    </div>\n    <div style=\"display: grid; gap: 8px;\">\n      <span style=\"font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-on-surface);\">Reporting line</span>\n      <awc-breadcrumbs data-p-crumbs label=\"Reporting line\" separator=\"›\"></awc-breadcrumbs>\n    </div>\n    <div style=\"display: grid; gap: 8px;\">\n      <span style=\"font: var(--md-sys-typescale-label-large); color: var(--md-sys-color-on-surface);\">Contact</span>\n      <div style=\"display: flex; flex-wrap: wrap; gap: 8px;\">\n        <awc-chip data-p-email variant=\"assist\" icon=\"mail\" label=\"\"></awc-chip>\n        <awc-chip data-p-phone variant=\"assist\" icon=\"call\" label=\"\"></awc-chip>\n      </div>\n    </div>\n  </div>\n</awc-side-sheet>";
export function setup(root) {

    const chart = root.querySelector('awc-organization-chart');
    // The component scrolls internally via its exported viewport part when the
    // tree outgrows the container. Start centered on the root node so the
    // first paint shows the CEO, not a cropped corner.
    setTimeout(() => {
      const viewport = chart.shadowRoot && chart.shadowRoot.querySelector('[part~="viewport"]');
      if (viewport) {
        viewport.scrollLeft = Math.max(0, (viewport.scrollWidth - viewport.clientWidth) / 2);
      }
    }, 400);
    const search = root.querySelector('awc-search');
    const resultsHost = root.querySelector('[data-results]');
    const sheet = root.querySelector('[data-profile]');
    const avatarEl = root.querySelector('[data-p-avatar]');
    const badgeEl = root.querySelector('[data-p-badge]');
    const nameEl = root.querySelector('[data-p-name]');
    const titleEl = root.querySelector('[data-p-title]');
    const reportsEl = root.querySelector('[data-p-reports]');
    const crumbsEl = root.querySelector('[data-p-crumbs]');
    const emailChip = root.querySelector('[data-p-email]');
    const phoneChip = root.querySelector('[data-p-phone]');

    // Flat records; the tree and the breadcrumb trail are both derived
    // from the manager field, so there is a single source of truth.
    const people = [
      { id: 'ceo', name: 'Mara Voss', title: 'Chief Executive Officer', manager: null,
        email: 'mara.voss@meridian.dev', phone: '+1 415 555 0138' },
      { id: 'vp-eng', name: 'Daniel Okafor', title: 'VP of Engineering', manager: 'ceo',
        email: 'daniel.okafor@meridian.dev', phone: '+1 415 555 0142' },
      { id: 'em-platform', name: 'Priya Raman', title: 'Engineering Manager, Platform', manager: 'vp-eng',
        email: 'priya.raman@meridian.dev', phone: '+1 415 555 0177' },
      { id: 'be-1', name: 'Jonas Keller', title: 'Senior Backend Engineer', manager: 'em-platform',
        email: 'jonas.keller@meridian.dev', phone: '+49 30 555 0104' },
      { id: 'fe-1', name: 'Alice Zhang', title: 'Frontend Engineer', manager: 'em-platform',
        email: 'alice.zhang@meridian.dev', phone: '+1 415 555 0191' },
      { id: 'sre', name: 'Tom Bradshaw', title: 'Site Reliability Lead', manager: 'vp-eng',
        email: 'tom.bradshaw@meridian.dev', phone: '+44 20 555 0126' },
      { id: 'design', name: 'Elena Petrescu', title: 'Head of Design', manager: 'ceo',
        email: 'elena.petrescu@meridian.dev', phone: '+40 21 555 0163' },
      { id: 'pd-1', name: 'Marcus Hale', title: 'Product Designer', manager: 'design',
        email: 'marcus.hale@meridian.dev', phone: '+1 415 555 0158' },
      { id: 'finance', name: 'Sofia Lindqvist', title: 'Finance Lead', manager: 'ceo',
        email: 'sofia.lindqvist@meridian.dev', phone: '+46 8 555 0119' },
    ];
    const byId = new Map(people.map(function (p) { return [p.id, p]; }));

    function initialsOf(name) {
      const parts = name.split(' ');
      const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
      return (parts[0].charAt(0) + last).toUpperCase();
    }

    function directReports(id) {
      return people.filter(function (p) { return p.manager === id; });
    }

    // Reassigning nodes resets fold state, but this tree renders fully
    // expanded anyway, so a rebuild per search is fine here.
    function buildTree(highlight) {
      const nodes = new Map();
      people.forEach(function (p) {
        nodes.set(p.id, {
          id: p.id, name: p.name, title: p.title, children: [],
          accent: highlight.has(p.id) ? 'var(--md-sys-color-tertiary)' : undefined,
        });
      });
      const roots = [];
      people.forEach(function (p) {
        if (p.manager && nodes.has(p.manager)) {
          nodes.get(p.manager).children.push(nodes.get(p.id));
        } else {
          roots.push(nodes.get(p.id));
        }
      });
      return roots;
    }

    chart.nodes = buildTree(new Set());

    function openProfile(id) {
      const person = byId.get(id);
      if (!person) return;
      // The sheet repeats the name as text, so the avatar stays decorative:
      // initials only, no name/label (see the awc-avatar manual).
      avatarEl.initials = initialsOf(person.name);
      nameEl.textContent = person.name;
      titleEl.textContent = person.title;
      const count = directReports(id).length;
      reportsEl.textContent = count === 0 ? 'No direct reports'
        : count === 1 ? '1 direct report' : count + ' direct reports';
      badgeEl.value = String(count);
      badgeEl.style.display = count === 0 ? 'none' : '';
      emailChip.label = person.email;
      phoneChip.label = person.phone;
      crumbsEl.innerHTML = '';
      const chain = [];
      let cursor = person;
      while (cursor) {
        chain.unshift(cursor);
        cursor = cursor.manager ? byId.get(cursor.manager) : null;
      }
      chain.forEach(function (p) {
        const crumb = document.createElement('awc-breadcrumb-item');
        crumb.textContent = p.name;
        crumbsEl.appendChild(crumb);
      });
      sheet.show();
    }

    chart.addEventListener('mdSelectionChange', function (e) {
      if (e.detail.selectedIds.length === 0) { sheet.close(); return; }
      openProfile(e.detail.selectedIds[0]);
    });

    // Clearing the selection on close lets the same card be re-selected.
    sheet.addEventListener('mdClose', function () { chart.selectedIds = []; });

    let matches = [];
    function pick(id) {
      search.close();
      chart.selectedIds = [id];
      openProfile(id);
    }

    function renderResults(query) {
      resultsHost.innerHTML = '';
      const q = query.toLowerCase();
      if (!q) { matches = []; chart.nodes = buildTree(new Set()); return; }
      matches = people.filter(function (p) {
        return p.name.toLowerCase().indexOf(q) !== -1
          || p.title.toLowerCase().indexOf(q) !== -1;
      });
      chart.nodes = buildTree(new Set(matches.map(function (p) { return p.id; })));
      matches.forEach(function (p) {
        const row = document.createElement('button');
        row.type = 'button';
        // data-search-result makes the row count toward the live-region
        // announcement and reachable with ArrowDown/ArrowUp from the input.
        row.setAttribute('data-search-result', '');
        row.style.cssText = 'display: flex; flex-direction: column; align-items: flex-start;'
          + 'gap: 2px; padding: 10px 16px; border: none; background: transparent;'
          + 'cursor: pointer; text-align: start; border-radius: 12px; inline-size: 100%;';
        const nm = document.createElement('span');
        nm.style.cssText = 'font: var(--md-sys-typescale-body-large); color: var(--md-sys-color-on-surface);';
        nm.textContent = p.name;
        const tl = document.createElement('span');
        tl.style.cssText = 'font: var(--md-sys-typescale-body-small); color: var(--md-sys-color-on-surface-variant);';
        tl.textContent = p.title;
        row.appendChild(nm);
        row.appendChild(tl);
        row.addEventListener('click', function () { pick(p.id); });
        resultsHost.appendChild(row);
      });
    }

    // One query source: mdSearch is debounced and de-duplicated on the
    // trimmed query. Enter opens the top match.
    search.addEventListener('mdSearch', function (e) { renderResults(e.detail.value); });
    search.addEventListener('mdSubmit', function () {
      if (matches.length > 0) pick(matches[0].id);
    });
}
export const code = {
  "react": "import { useMemo, useRef, useState } from 'react';\nimport {\n  AwcAvatar, AwcBadge, AwcBreadcrumbItem, AwcBreadcrumbs, AwcChip,\n  AwcOrganizationChart, AwcSearch, AwcSideSheet,\n} from '@awc-ui/react';\n\n// Flat records; the tree and the breadcrumb trail are both derived\n// from the manager field, so there is a single source of truth.\nconst PEOPLE = [\n  { id: 'ceo', name: 'Mara Voss', title: 'Chief Executive Officer', manager: null,\n    email: 'mara.voss@meridian.dev', phone: '+1 415 555 0138' },\n  { id: 'vp-eng', name: 'Daniel Okafor', title: 'VP of Engineering', manager: 'ceo',\n    email: 'daniel.okafor@meridian.dev', phone: '+1 415 555 0142' },\n  { id: 'em-platform', name: 'Priya Raman', title: 'Engineering Manager, Platform',\n    manager: 'vp-eng', email: 'priya.raman@meridian.dev', phone: '+1 415 555 0177' },\n  { id: 'fe-1', name: 'Alice Zhang', title: 'Frontend Engineer', manager: 'em-platform',\n    email: 'alice.zhang@meridian.dev', phone: '+1 415 555 0191' },\n  { id: 'design', name: 'Elena Petrescu', title: 'Head of Design', manager: 'ceo',\n    email: 'elena.petrescu@meridian.dev', phone: '+40 21 555 0163' },\n];\n\nconst initialsOf = (name) => {\n  const parts = name.split(' ');\n  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';\n  return (parts[0].charAt(0) + last).toUpperCase();\n};\n\nconst buildTree = (highlight) => {\n  const byId = new Map(PEOPLE.map((p) => [p.id, {\n    id: p.id, name: p.name, title: p.title, children: [],\n    accent: highlight.has(p.id) ? 'var(--md-sys-color-tertiary)' : undefined,\n  }]));\n  const roots = [];\n  for (const p of PEOPLE) {\n    if (p.manager) byId.get(p.manager).children.push(byId.get(p.id));\n    else roots.push(byId.get(p.id));\n  }\n  return roots;\n};\n\nexport default function OrgChartExplorer() {\n  const searchRef = useRef(null);\n  const [query, setQuery] = useState('');\n  const [selectedId, setSelectedId] = useState(null);\n\n  const matches = useMemo(() => {\n    const q = query.trim().toLowerCase();\n    if (!q) return [];\n    return PEOPLE.filter((p) =>\n      p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q));\n  }, [query]);\n\n  const nodes = useMemo(\n    () => buildTree(new Set(matches.map((p) => p.id))), [matches]);\n\n  const person = PEOPLE.find((p) => p.id === selectedId) ?? null;\n  const reportCount = person\n    ? PEOPLE.filter((p) => p.manager === person.id).length : 0;\n  const chain = [];\n  for (let c = person; c; c = PEOPLE.find((p) => p.id === c.manager) ?? null) {\n    chain.unshift(c);\n  }\n\n  const pick = (id) => {\n    searchRef.current?.close();\n    setSelectedId(id);\n  };\n\n  return (\n    <div style={{ display: 'grid', gap: 20 }}>\n      <AwcSearch ref={searchRef} layout=\"docked\" trigger=\"bar\" fullWidth\n        debounce={200} placeholder=\"Search people and roles\"\n        resultsLabel=\"{count} people found\"\n        noResultsLabel=\"No one matches that search\"\n        onMdSearch={(e) => setQuery(e.detail.value)}\n        onMdSubmit={() => { if (matches.length > 0) pick(matches[0].id); }}>\n        <div slot=\"results\" style={{ display: 'grid', gap: 2, padding: 8 }}>\n          {matches.map((p) => (\n            <button key={p.id} type=\"button\" data-search-result=\"\"\n              onClick={() => pick(p.id)}>\n              {p.name} — {p.title}\n            </button>\n          ))}\n        </div>\n      </AwcSearch>\n\n      <AwcOrganizationChart selectionMode=\"single\" nodes={nodes}\n        selectedIds={person ? [person.id] : []}\n        label=\"Meridian Robotics reporting structure\"\n        onMdSelectionChange={(e) => setSelectedId(e.detail.selectedIds[0] ?? null)}>\n        <div slot=\"empty\">No people loaded.</div>\n      </AwcOrganizationChart>\n\n      {/* Clearing the selection on close lets the same card be re-selected. */}\n      <AwcSideSheet variant=\"modal\" headline=\"Profile\" open={person !== null}\n        onMdClose={() => setSelectedId(null)}>\n        {person && (\n          <div style={{ display: 'grid', gap: 20 }}>\n            <span style={{ position: 'relative', display: 'inline-block' }}>\n              <AwcAvatar size=\"large\" initials={initialsOf(person.name)} />\n              {reportCount > 0 && <AwcBadge value={String(reportCount)} />}\n            </span>\n            <div>\n              <div>{person.name}</div>\n              <div>{person.title}</div>\n              <div>{reportCount === 0 ? 'No direct reports'\n                : reportCount === 1 ? '1 direct report'\n                : reportCount + ' direct reports'}</div>\n            </div>\n            <AwcBreadcrumbs label=\"Reporting line\" separator=\"›\">\n              {chain.map((p) => (\n                <AwcBreadcrumbItem key={p.id}>{p.name}</AwcBreadcrumbItem>\n              ))}\n            </AwcBreadcrumbs>\n            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>\n              <AwcChip variant=\"assist\" icon=\"mail\" label={person.email} />\n              <AwcChip variant=\"assist\" icon=\"call\" label={person.phone} />\n            </div>\n          </div>\n        )}\n      </AwcSideSheet>\n    </div>\n  );\n}",
  "angular": "// org-chart-explorer.component.ts\nimport { Component, computed, signal } from '@angular/core';\nimport {\n  AwcAvatar, AwcBadge, AwcBreadcrumbItem, AwcBreadcrumbs, AwcChip,\n  AwcOrganizationChart, AwcSearch, AwcSideSheet,\n} from '@awc-ui/angular';\n\ninterface Person {\n  id: string; name: string; title: string;\n  manager: string | null; email: string; phone: string;\n}\n\n// Flat records; tree and breadcrumbs both derive from the manager field.\nconst PEOPLE: Person[] = [\n  { id: 'ceo', name: 'Mara Voss', title: 'Chief Executive Officer', manager: null,\n    email: 'mara.voss@meridian.dev', phone: '+1 415 555 0138' },\n  { id: 'vp-eng', name: 'Daniel Okafor', title: 'VP of Engineering', manager: 'ceo',\n    email: 'daniel.okafor@meridian.dev', phone: '+1 415 555 0142' },\n  { id: 'em-platform', name: 'Priya Raman', title: 'Engineering Manager, Platform',\n    manager: 'vp-eng', email: 'priya.raman@meridian.dev', phone: '+1 415 555 0177' },\n  { id: 'fe-1', name: 'Alice Zhang', title: 'Frontend Engineer', manager: 'em-platform',\n    email: 'alice.zhang@meridian.dev', phone: '+1 415 555 0191' },\n  { id: 'design', name: 'Elena Petrescu', title: 'Head of Design', manager: 'ceo',\n    email: 'elena.petrescu@meridian.dev', phone: '+40 21 555 0163' },\n];\n\n@Component({\n  selector: 'app-org-chart-explorer',\n  standalone: true,\n  imports: [\n    AwcAvatar, AwcBadge, AwcBreadcrumbItem, AwcBreadcrumbs, AwcChip,\n    AwcOrganizationChart, AwcSearch, AwcSideSheet,\n  ],\n  templateUrl: './org-chart-explorer.component.html',\n})\nexport class OrgChartExplorerComponent {\n  query = signal('');\n  selectedId = signal<string | null>(null);\n\n  matches = computed(() => {\n    const q = this.query().trim().toLowerCase();\n    if (!q) return [];\n    return PEOPLE.filter((p) =>\n      p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q));\n  });\n\n  nodes = computed(() => {\n    const hits = new Set(this.matches().map((p) => p.id));\n    const byId = new Map<string, any>(PEOPLE.map((p) => [p.id, {\n      id: p.id, name: p.name, title: p.title, children: [],\n      accent: hits.has(p.id) ? 'var(--md-sys-color-tertiary)' : undefined,\n    }]));\n    const roots: any[] = [];\n    for (const p of PEOPLE) {\n      if (p.manager) byId.get(p.manager).children.push(byId.get(p.id));\n      else roots.push(byId.get(p.id));\n    }\n    return roots;\n  });\n\n  person = computed(() => PEOPLE.find((p) => p.id === this.selectedId()) ?? null);\n  selectedIds = computed(() => { const p = this.person(); return p ? [p.id] : []; });\n  reportCount = computed(() => {\n    const me = this.person();\n    return me ? PEOPLE.filter((p) => p.manager === me.id).length : 0;\n  });\n  chain = computed(() => {\n    const trail: Person[] = [];\n    let cursor = this.person();\n    while (cursor) {\n      trail.unshift(cursor);\n      const mgr: string | null = cursor.manager;\n      cursor = mgr ? PEOPLE.find((p) => p.id === mgr) ?? null : null;\n    }\n    return trail;\n  });\n\n  initialsOf(name: string): string {\n    const parts = name.split(' ');\n    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';\n    return (parts[0].charAt(0) + last).toUpperCase();\n  }\n\n  reportsLabel(): string {\n    const n = this.reportCount();\n    return n === 0 ? 'No direct reports'\n      : n === 1 ? '1 direct report' : n + ' direct reports';\n  }\n\n  onQuery(e: CustomEvent<{ value: string }>): void {\n    this.query.set(e.detail.value);\n  }\n\n  onSelection(e: CustomEvent<{ selectedIds: string[] }>): void {\n    this.selectedId.set(e.detail.selectedIds[0] ?? null);\n  }\n\n  // awc-search's close() is proxied onto the Angular wrapper, so the\n  // template reference variable can call it directly.\n  pick(id: string, search: AwcSearch): void {\n    search.close();\n    this.selectedId.set(id);\n  }\n\n  pickTop(search: AwcSearch): void {\n    const m = this.matches();\n    if (m.length > 0) this.pick(m[0].id, search);\n  }\n}\n\n<!-- org-chart-explorer.component.html -->\n<awc-search #search layout=\"docked\" trigger=\"bar\" [fullWidth]=\"true\"\n  [debounce]=\"200\" placeholder=\"Search people and roles\"\n  resultsLabel=\"{count} people found\"\n  noResultsLabel=\"No one matches that search\"\n  (mdSearch)=\"onQuery($event)\" (mdSubmit)=\"pickTop(search)\">\n  <div slot=\"results\">\n    @for (p of matches(); track p.id) {\n      <button type=\"button\" data-search-result (click)=\"pick(p.id, search)\">\n        {{ p.name }} — {{ p.title }}\n      </button>\n    }\n  </div>\n</awc-search>\n\n<awc-organization-chart selectionMode=\"single\" [nodes]=\"nodes()\"\n  [selectedIds]=\"selectedIds()\"\n  label=\"Meridian Robotics reporting structure\"\n  (mdSelectionChange)=\"onSelection($event)\">\n  <div slot=\"empty\">No people loaded.</div>\n</awc-organization-chart>\n\n<!-- Clearing the selection on close lets the same card be re-selected. -->\n<awc-side-sheet variant=\"modal\" headline=\"Profile\"\n  [open]=\"person() !== null\" (mdClose)=\"selectedId.set(null)\">\n  @if (person(); as p) {\n    <span style=\"position: relative; display: inline-block;\">\n      <awc-avatar size=\"large\" [initials]=\"initialsOf(p.name)\"></awc-avatar>\n      @if (reportCount() > 0) {\n        <awc-badge [value]=\"'' + reportCount()\"></awc-badge>\n      }\n    </span>\n    <div>{{ p.name }}</div>\n    <div>{{ p.title }}</div>\n    <div>{{ reportsLabel() }}</div>\n    <awc-breadcrumbs label=\"Reporting line\" separator=\"›\">\n      @for (c of chain(); track c.id) {\n        <awc-breadcrumb-item>{{ c.name }}</awc-breadcrumb-item>\n      }\n    </awc-breadcrumbs>\n    <awc-chip variant=\"assist\" icon=\"mail\" [label]=\"p.email\"></awc-chip>\n    <awc-chip variant=\"assist\" icon=\"call\" [label]=\"p.phone\"></awc-chip>\n  }\n</awc-side-sheet>",
  "vue": "<script setup lang=\"ts\">\nimport { computed, ref } from 'vue';\nimport {\n  AwcAvatar, AwcBadge, AwcBreadcrumbItem, AwcBreadcrumbs, AwcChip,\n  AwcOrganizationChart, AwcSearch, AwcSideSheet,\n} from '@awc-ui/vue';\n\n// Flat records; tree and breadcrumbs both derive from the manager field.\nconst PEOPLE = [\n  { id: 'ceo', name: 'Mara Voss', title: 'Chief Executive Officer', manager: null,\n    email: 'mara.voss@meridian.dev', phone: '+1 415 555 0138' },\n  { id: 'vp-eng', name: 'Daniel Okafor', title: 'VP of Engineering', manager: 'ceo',\n    email: 'daniel.okafor@meridian.dev', phone: '+1 415 555 0142' },\n  { id: 'em-platform', name: 'Priya Raman', title: 'Engineering Manager, Platform',\n    manager: 'vp-eng', email: 'priya.raman@meridian.dev', phone: '+1 415 555 0177' },\n  { id: 'fe-1', name: 'Alice Zhang', title: 'Frontend Engineer', manager: 'em-platform',\n    email: 'alice.zhang@meridian.dev', phone: '+1 415 555 0191' },\n  { id: 'design', name: 'Elena Petrescu', title: 'Head of Design', manager: 'ceo',\n    email: 'elena.petrescu@meridian.dev', phone: '+40 21 555 0163' },\n];\n\nconst query = ref('');\nconst selectedId = ref<string | null>(null);\n// The wrapper's root node IS the awc-search element, so its close()\n// method is reachable through the component ref's $el.\nconst searchRef = ref<any>(null);\n\nconst matches = computed(() => {\n  const q = query.value.trim().toLowerCase();\n  if (!q) return [];\n  return PEOPLE.filter((p) =>\n    p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q));\n});\n\nconst nodes = computed(() => {\n  const hits = new Set(matches.value.map((p) => p.id));\n  const byId = new Map<string, any>(PEOPLE.map((p) => [p.id, {\n    id: p.id, name: p.name, title: p.title, children: [],\n    accent: hits.has(p.id) ? 'var(--md-sys-color-tertiary)' : undefined,\n  }]));\n  const roots: any[] = [];\n  for (const p of PEOPLE) {\n    if (p.manager) byId.get(p.manager).children.push(byId.get(p.id));\n    else roots.push(byId.get(p.id));\n  }\n  return roots;\n});\n\nconst person = computed(() => PEOPLE.find((p) => p.id === selectedId.value) ?? null);\nconst selectedIds = computed(() => (person.value ? [person.value.id] : []));\nconst reportCount = computed(() => {\n  const me = person.value;\n  return me ? PEOPLE.filter((p) => p.manager === me.id).length : 0;\n});\nconst chain = computed(() => {\n  const trail: Array<(typeof PEOPLE)[number]> = [];\n  let cursor = person.value;\n  while (cursor) {\n    trail.unshift(cursor);\n    const mgr: string | null = cursor.manager;\n    cursor = mgr ? PEOPLE.find((p) => p.id === mgr) ?? null : null;\n  }\n  return trail;\n});\nconst reportsLabel = computed(() => {\n  const n = reportCount.value;\n  return n === 0 ? 'No direct reports'\n    : n === 1 ? '1 direct report' : n + ' direct reports';\n});\n\nfunction initialsOf(name: string): string {\n  const parts = name.split(' ');\n  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';\n  return (parts[0].charAt(0) + last).toUpperCase();\n}\n\nfunction pick(id: string): void {\n  if (searchRef.value) searchRef.value.$el.close();\n  selectedId.value = id;\n}\n\nfunction onQuery(e: CustomEvent<{ value: string }>) { query.value = e.detail.value; }\nfunction onSubmit() { if (matches.value.length > 0) pick(matches.value[0].id); }\nfunction onSelection(e: CustomEvent<{ selectedIds: string[] }>) {\n  selectedId.value = e.detail.selectedIds[0] ?? null;\n}\n</script>\n\n<template>\n  <AwcSearch ref=\"searchRef\" layout=\"docked\" trigger=\"bar\" :fullWidth=\"true\"\n    :debounce=\"200\" placeholder=\"Search people and roles\"\n    resultsLabel=\"{count} people found\"\n    noResultsLabel=\"No one matches that search\"\n    @mdSearch=\"onQuery\" @mdSubmit=\"onSubmit\">\n    <div slot=\"results\">\n      <button v-for=\"p in matches\" :key=\"p.id\" type=\"button\" data-search-result\n        @click=\"pick(p.id)\">\n        {{ p.name }} — {{ p.title }}\n      </button>\n    </div>\n  </AwcSearch>\n\n  <AwcOrganizationChart selectionMode=\"single\" :nodes=\"nodes\"\n    :selectedIds=\"selectedIds\" label=\"Meridian Robotics reporting structure\"\n    @mdSelectionChange=\"onSelection\">\n    <div slot=\"empty\">No people loaded.</div>\n  </AwcOrganizationChart>\n\n  <!-- Clearing the selection on close lets the same card be re-selected. -->\n  <AwcSideSheet variant=\"modal\" headline=\"Profile\" :open=\"person !== null\"\n    @mdClose=\"selectedId = null\">\n    <template v-if=\"person\">\n      <span style=\"position: relative; display: inline-block;\">\n        <AwcAvatar size=\"large\" :initials=\"initialsOf(person.name)\" />\n        <AwcBadge v-if=\"reportCount > 0\" :value=\"'' + reportCount\" />\n      </span>\n      <div>{{ person.name }}</div>\n      <div>{{ person.title }}</div>\n      <div>{{ reportsLabel }}</div>\n      <AwcBreadcrumbs label=\"Reporting line\" separator=\"›\">\n        <AwcBreadcrumbItem v-for=\"c in chain\" :key=\"c.id\">{{ c.name }}</AwcBreadcrumbItem>\n      </AwcBreadcrumbs>\n      <AwcChip variant=\"assist\" icon=\"mail\" :label=\"person.email\" />\n      <AwcChip variant=\"assist\" icon=\"call\" :label=\"person.phone\" />\n    </template>\n  </AwcSideSheet>\n</template>",
  "svelte": "<script>\n  import { onMount } from 'svelte';\n  // Registers every awc-* element once on the client. In SvelteKit run this\n  // browser-side only: if (browser) defineCustomElements(window);\n  import { defineCustomElements } from '@awc-ui/svelte';\n  defineCustomElements(window);\n\n  // Flat records; tree and breadcrumbs both derive from the manager field.\n  const PEOPLE = [\n    { id: 'ceo', name: 'Mara Voss', title: 'Chief Executive Officer', manager: null,\n      email: 'mara.voss@meridian.dev', phone: '+1 415 555 0138' },\n    { id: 'vp-eng', name: 'Daniel Okafor', title: 'VP of Engineering', manager: 'ceo',\n      email: 'daniel.okafor@meridian.dev', phone: '+1 415 555 0142' },\n    { id: 'em-platform', name: 'Priya Raman', title: 'Engineering Manager, Platform',\n      manager: 'vp-eng', email: 'priya.raman@meridian.dev', phone: '+1 415 555 0177' },\n    { id: 'fe-1', name: 'Alice Zhang', title: 'Frontend Engineer', manager: 'em-platform',\n      email: 'alice.zhang@meridian.dev', phone: '+1 415 555 0191' },\n    { id: 'design', name: 'Elena Petrescu', title: 'Head of Design', manager: 'ceo',\n      email: 'elena.petrescu@meridian.dev', phone: '+40 21 555 0163' },\n  ];\n\n  let query = '';\n  let selectedId = null;\n  let searchEl;\n  let chartEl;\n  let chartReady = false;\n\n  onMount(async () => {\n    await customElements.whenDefined('awc-organization-chart');\n    chartReady = true;\n  });\n\n  function initialsOf(name) {\n    const parts = name.split(' ');\n    const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';\n    return (parts[0].charAt(0) + last).toUpperCase();\n  }\n\n  function buildTree(highlight) {\n    const byId = new Map(PEOPLE.map((p) => [p.id, {\n      id: p.id, name: p.name, title: p.title, children: [],\n      accent: highlight.has(p.id) ? 'var(--md-sys-color-tertiary)' : undefined,\n    }]));\n    const roots = [];\n    for (const p of PEOPLE) {\n      if (p.manager) byId.get(p.manager).children.push(byId.get(p.id));\n      else roots.push(byId.get(p.id));\n    }\n    return roots;\n  }\n\n  function trailOf(p) {\n    const trail = [];\n    let cursor = p;\n    while (cursor) {\n      trail.unshift(cursor);\n      cursor = cursor.manager ? PEOPLE.find((x) => x.id === cursor.manager) : null;\n    }\n    return trail;\n  }\n\n  function pick(id) {\n    if (searchEl) searchEl.close();\n    selectedId = id;\n  }\n\n  $: q = query.trim().toLowerCase();\n  $: matches = q ? PEOPLE.filter((p) =>\n    p.name.toLowerCase().includes(q) || p.title.toLowerCase().includes(q)) : [];\n  $: person = PEOPLE.find((p) => p.id === selectedId) || null;\n  $: reportCount = person\n    ? PEOPLE.filter((p) => p.manager === person.id).length : 0;\n  $: chain = trailOf(person);\n  $: reportsLabel = reportCount === 0 ? 'No direct reports'\n    : reportCount === 1 ? '1 direct report' : reportCount + ' direct reports';\n\n  // nodes and selectedIds are array props no attribute can carry — assign\n  // them once the element has upgraded, and again whenever they change.\n  $: if (chartReady && chartEl) {\n    chartEl.nodes = buildTree(new Set(matches.map((p) => p.id)));\n    chartEl.selectedIds = selectedId ? [selectedId] : [];\n  }\n</script>\n\n<awc-search bind:this={searchEl} layout=\"docked\" trigger=\"bar\" full-width\n  debounce=\"200\" placeholder=\"Search people and roles\"\n  results-label={'{count} people found'}\n  no-results-label=\"No one matches that search\"\n  on:mdSearch={(e) => (query = e.detail.value)}\n  on:mdSubmit={() => matches.length > 0 && pick(matches[0].id)}>\n  <div slot=\"results\">\n    {#each matches as p (p.id)}\n      <button type=\"button\" data-search-result on:click={() => pick(p.id)}>\n        {p.name} — {p.title}\n      </button>\n    {/each}\n  </div>\n</awc-search>\n\n<awc-organization-chart bind:this={chartEl} selection-mode=\"single\"\n  label=\"Meridian Robotics reporting structure\"\n  on:mdSelectionChange={(e) => (selectedId = e.detail.selectedIds[0] || null)}>\n  <div slot=\"empty\">No people loaded.</div>\n</awc-organization-chart>\n\n<!-- Clearing the selection on close lets the same card be re-selected. -->\n<awc-side-sheet variant=\"modal\" headline=\"Profile\" open={person !== null}\n  on:mdClose={() => (selectedId = null)}>\n  {#if person}\n    <span style=\"position: relative; display: inline-block;\">\n      <awc-avatar size=\"large\" initials={initialsOf(person.name)}></awc-avatar>\n      {#if reportCount > 0}\n        <awc-badge value={String(reportCount)}></awc-badge>\n      {/if}\n    </span>\n    <div>{person.name}</div>\n    <div>{person.title}</div>\n    <div>{reportsLabel}</div>\n    <awc-breadcrumbs label=\"Reporting line\" separator=\"›\">\n      {#each chain as c (c.id)}\n        <awc-breadcrumb-item>{c.name}</awc-breadcrumb-item>\n      {/each}\n    </awc-breadcrumbs>\n    <awc-chip variant=\"assist\" icon=\"mail\" label={person.email}></awc-chip>\n    <awc-chip variant=\"assist\" icon=\"call\" label={person.phone}></awc-chip>\n  {/if}\n</awc-side-sheet>"
};
