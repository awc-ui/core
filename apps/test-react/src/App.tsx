import { useState } from 'react';

declare global {
  namespace JSX {
    interface IntrinsicElements {
      [elemName: string]: any;
    }
  }
}

export default function App() {
  const [dark, setDark] = useState(false);
  const [checked, setChecked] = useState(false);
  const [switched, setSwitched] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bottomSheetOpen, setBottomSheetOpen] = useState(false);

  const toggleTheme = () => {
    const newDark = !dark;
    setDark(newDark);
    document.documentElement.setAttribute('data-theme', newDark ? 'dark' : '');
    document.documentElement.style.backgroundColor = newDark ? 'var(--md-sys-color-background)' : '';
  };

  return (
    <div className="app" style={{ padding: '24px', fontFamily: 'Roboto, sans-serif', backgroundColor: 'var(--md-sys-color-background)', color: 'var(--md-sys-color-on-background)', minHeight: '100vh' }}>
      <h1 style={{ fontSize: '32px', fontWeight: 400, marginBottom: '8px' }}>AWC UI React Integration</h1>
      <p style={{ color: 'var(--md-sys-color-on-surface-variant)', marginBottom: '32px' }}>All 34 Material Design 3 components</p>

      {/* Theme Toggle */}
      <section className="catalog-theme-sample" style={{ marginBottom: '32px' }}>
        <awc-button variant="tonal" onClick={toggleTheme}>
          {dark ? '☀️ Light Mode' : '🌙 Dark Mode'}
        </awc-button>
      </section>

      {/* Buttons */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Buttons</h2>
        <div className="catalog-button-samples">
          <awc-button variant="filled">Filled</awc-button>
          <awc-button variant="outlined">Outlined</awc-button>
          <awc-button variant="text">Text</awc-button>
          <awc-button variant="elevated">Elevated</awc-button>
          <awc-button variant="tonal">Tonal</awc-button>
          <awc-button variant="filled" icon="add">With Icon</awc-button>
          <awc-button variant="filled" disabled>Disabled</awc-button>
          <awc-button variant="filled" loading>Loading</awc-button>
        </div>
      </section>

      {/* Icon Buttons */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Icon Buttons</h2>
        <div className="catalog-icon-samples">
          <awc-icon-button variant="standard" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="filled" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="outlined" icon="favorite"></awc-icon-button>
          <awc-icon-button variant="tonal" icon="favorite"></awc-icon-button>
        </div>
      </section>

      {/* FABs */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>FABs</h2>
        <div className="catalog-fab-samples" style={{ gap: '16px' }}>
          <div className="catalog-fab-sample"><awc-fab variant="primary" icon="add"></awc-fab></div>
          <div className="catalog-fab-sample catalog-fab-sample--medium"><awc-fab variant="primary" size="medium" icon="add"></awc-fab></div>
          <div className="catalog-fab-sample catalog-fab-sample--medium"><awc-fab variant="secondary" size="medium" icon="favorite"></awc-fab></div>
          <div className="catalog-fab-sample catalog-fab-sample--extended"><awc-fab variant="primary" icon="add" label="Create"></awc-fab></div>
        </div>
      </section>

      {/* Text Fields */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Text Fields</h2>
        <div className="catalog-field-samples" style={{ gap: '16px' }}>
          <div className="catalog-field-sample"><awc-text-field variant="filled" label="Filled"></awc-text-field></div>
          <div className="catalog-field-sample"><awc-text-field variant="outlined" label="Outlined"></awc-text-field></div>
          <div className="catalog-field-sample catalog-field-sample--supporting"><awc-text-field variant="filled" label="Error" error error-text="Required"></awc-text-field></div>
          <div className="catalog-field-sample"><awc-text-field variant="filled" label="Disabled" disabled></awc-text-field></div>
        </div>
      </section>

      {/* Select */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Select</h2>
        <div className="catalog-field-samples" style={{ gap: '16px' }}>
          <div className="catalog-field-sample catalog-field-sample--select">
            <awc-select label="Color" variant="filled">
              <awc-select-option value="red">Red</awc-select-option>
              <awc-select-option value="green">Green</awc-select-option>
              <awc-select-option value="blue">Blue</awc-select-option>
            </awc-select>
          </div>
          <div className="catalog-field-sample catalog-field-sample--select">
            <awc-select label="Size" variant="outlined">
              <awc-select-option value="s">Small</awc-select-option>
              <awc-select-option value="m">Medium</awc-select-option>
              <awc-select-option value="l">Large</awc-select-option>
            </awc-select>
          </div>
        </div>
      </section>

      {/* Checkboxes & Radio */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Checkboxes & Radio</h2>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="catalog-choice-sample">
              <awc-checkbox
                checked={checked}
                onMdChange={(e: CustomEvent) => setChecked(e.detail.checked)}
              ></awc-checkbox>
            </div>
            <span>Checkbox {checked ? '(checked)' : '(unchecked)'}</span>
          </div>
          <div className="catalog-choice-sample">
            <awc-radio name="r" value="a"></awc-radio>
          </div>
          <div className="catalog-choice-sample">
            <awc-radio name="r" value="b"></awc-radio>
          </div>
          <div className="catalog-choice-sample">
            <awc-radio name="r" value="c" disabled></awc-radio>
          </div>
        </div>
      </section>

      {/* Switch */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Switch</h2>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div className="catalog-choice-sample catalog-choice-sample--switch">
            <awc-switch
              selected={switched}
              onMdChange={(e: CustomEvent) => setSwitched(e.detail)}
            ></awc-switch>
          </div>
          <span>{switched ? 'On' : 'Off'}</span>
          <div className="catalog-choice-sample catalog-choice-sample--switch">
            <awc-switch selected icons></awc-switch>
          </div>
          <div className="catalog-choice-sample catalog-choice-sample--switch">
            <awc-switch disabled></awc-switch>
          </div>
        </div>
      </section>

      {/* Chips */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Chips</h2>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <awc-chip variant="assist" label="Assist"></awc-chip>
          <awc-chip variant="filter" label="Filter"></awc-chip>
          <awc-chip variant="input" label="Input" removable></awc-chip>
          <awc-chip variant="suggestion" label="Suggestion"></awc-chip>
          <awc-chip variant="filter" label="Selected" selected></awc-chip>
        </div>
      </section>

      {/* Dialog */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Dialog</h2>
        <awc-button variant="outlined" onClick={() => setDialogOpen(true)}>Open Dialog</awc-button>
        <awc-dialog
          open={dialogOpen}
          headline="Confirm Action"
          onMdCancel={() => setDialogOpen(false)}
        >
          <p>Are you sure you want to proceed with this action?</p>
          <div slot="actions">
            <awc-button variant="text" onClick={() => setDialogOpen(false)}>Cancel</awc-button>
            <awc-button variant="filled" onClick={() => setDialogOpen(false)}>Confirm</awc-button>
          </div>
        </awc-dialog>
      </section>

      {/* Snackbar */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Snackbar</h2>
        <awc-button variant="outlined" onClick={() => { const s = document.querySelector('#snackbar') as any; s?.show(); }}>
          Show Snackbar
        </awc-button>
        <awc-snackbar id="snackbar" message="File saved successfully" action="Undo" auto-hide-duration="3000"></awc-snackbar>
      </section>

      {/* Progress */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Progress Indicators</h2>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center', flexWrap: 'wrap' }}>
          <awc-progress-indicator variant="circular" value="75"></awc-progress-indicator>
          <awc-progress-indicator variant="circular" indeterminate></awc-progress-indicator>
          <div style={{ width: '200px' }}>
            <awc-progress-indicator variant="linear" value="60"></awc-progress-indicator>
          </div>
          <div style={{ width: '200px' }}>
            <awc-progress-indicator variant="linear" indeterminate></awc-progress-indicator>
          </div>
        </div>
      </section>

      {/* Cards */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Cards</h2>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          {(['elevated', 'filled', 'outlined'] as const).map(v => (
            <awc-card key={v} variant={v} style={{ width: '200px' }}>
              <div slot="header" style={{ padding: '16px 16px 0', fontWeight: 500, textTransform: 'capitalize' }}>{v}</div>
              <p style={{ padding: '16px', margin: 0, fontSize: '14px', color: 'var(--md-sys-color-on-surface-variant)' }}>Card content</p>
            </awc-card>
          ))}
        </div>
      </section>

      {/* Navigation Bar */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Navigation Bar</h2>
        <div style={{ width: '400px' }}>
          <awc-navigation-bar>
            <awc-navigation-tab label="Home" icon="home" active></awc-navigation-tab>
            <awc-navigation-tab label="Search" icon="search"></awc-navigation-tab>
            <awc-navigation-tab label="Library" icon="library_music"></awc-navigation-tab>
            <awc-navigation-tab label="Profile" icon="person" badge badge-value="3"></awc-navigation-tab>
          </awc-navigation-bar>
        </div>
      </section>

      {/* Tabs */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Tabs</h2>
        <div style={{ width: '460px' }}>
          <awc-tabs active-tab-index="1">
            <awc-tab label="Overview" icon="dashboard"></awc-tab>
            <awc-tab label="Details" icon="info" active></awc-tab>
            <awc-tab label="Settings" icon="settings"></awc-tab>
          </awc-tabs>
        </div>
      </section>

      {/* Top App Bar */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>App Bar — Top</h2>
        <div style={{ border: '1px solid var(--md-sys-color-outline-variant)' }}>
          <awc-app-bar title-alignment="center" headline="Inbox">
            <awc-icon-button slot="leading" icon="menu"></awc-icon-button>
            <awc-icon-button slot="trailing" icon="search"></awc-icon-button>
          </awc-app-bar>
        </div>
      </section>

      {/* Date Picker */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Date Picker</h2>
        <div style={{ width: '260px' }}>
          <awc-date-picker label="Meeting Date" value="2026-03-12"></awc-date-picker>
        </div>
      </section>

      {/* List & Menu */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>List, Menu & Sub Menu Item</h2>
        <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <div style={{ width: '320px' }}>
            <awc-list>
              <awc-list-item headline="Profile" supporting-text="Manage account" leading-icon="person"></awc-list-item>
              <awc-divider></awc-divider>
              <awc-list-item headline="Notifications" supporting-text="Push and email settings" trailing-icon="chevron_right"></awc-list-item>
            </awc-list>
          </div>
          <div>
            <awc-button id="menu-anchor" variant="outlined" onClick={() => setMenuOpen((v) => !v)}>
              {menuOpen ? 'Close Menu' : 'Open Menu'}
            </awc-button>
            <awc-menu anchor="menu-anchor" open={menuOpen} placement="bottom-start">
              <awc-menu-item headline="Edit" leading-icon="edit"></awc-menu-item>
              <awc-sub-menu-item headline="More options" leading-icon="more_horiz">
                <awc-menu slot="submenu">
                  <awc-menu-item headline="Archive"></awc-menu-item>
                  <awc-menu-item headline="Delete"></awc-menu-item>
                </awc-menu>
              </awc-sub-menu-item>
            </awc-menu>
          </div>
        </div>
      </section>

      {/* Badge & Tooltip */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Badge & Tooltip</h2>
        <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
          <div style={{ position: 'relative', display: 'inline-block' }}>
            <awc-icon-button icon="mail"></awc-icon-button>
            <awc-badge value="14" max="99"></awc-badge>
          </div>
          <awc-tooltip content="This is a rich tooltip" headline="Tooltip title" variant="rich">
            <awc-button variant="tonal">Hover target</awc-button>
          </awc-tooltip>
        </div>
      </section>

      {/* Navigation Rail */}
      <section style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Navigation Rail</h2>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start', minHeight: '260px' }}>
          <awc-navigation-rail alignment="top" has-fab>
            <awc-fab slot="fab" icon="add" size="small"></awc-fab>
            <awc-navigation-rail-tab label="Home" icon="home" active></awc-navigation-rail-tab>
            <awc-navigation-rail-tab label="Search" icon="search"></awc-navigation-rail-tab>
            <awc-navigation-rail-tab label="Profile" icon="person" badge badge-value="2"></awc-navigation-rail-tab>
          </awc-navigation-rail>
        </div>
      </section>

      {/* Navigation Bar & Bottom Sheet */}
      <section style={{ marginBottom: '48px' }}>
        <h2 style={{ fontSize: '22px', marginBottom: '16px' }}>Navigation Bar & Bottom Sheet</h2>
        <div style={{ display: 'grid', gap: '16px' }}>
          <div>
            <awc-button variant="outlined" onClick={() => setBottomSheetOpen((v) => !v)}>
              {bottomSheetOpen ? 'Close Bottom Sheet' : 'Open Bottom Sheet'}
            </awc-button>
          </div>
          <awc-navigation-bar>
            <awc-navigation-tab label="Home" icon="home" active></awc-navigation-tab>
            <awc-navigation-tab label="Search" icon="search"></awc-navigation-tab>
            <awc-navigation-tab label="Favorites" icon="favorite"></awc-navigation-tab>
          </awc-navigation-bar>
          <awc-bottom-sheet open={bottomSheetOpen} onMdClose={() => setBottomSheetOpen(false)} variant="standard" headline="Quick actions">
            <awc-list>
              <awc-list-item headline="Share" leading-icon="share"></awc-list-item>
              <awc-list-item headline="Save" leading-icon="bookmark"></awc-list-item>
            </awc-list>
          </awc-bottom-sheet>
        </div>
      </section>
    </div>
  );
}
