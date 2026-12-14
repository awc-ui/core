// A synthetic Stencil JsonDocs (4.44.0 shape) for the metadata target tests.
// It carries what the target must drop or normalize: absolute paths, a
// timestamp, compiler versions, readme/usage/styles/parts/listeners and other
// excluded fields, CRLF strings, unsorted arrays and keys, and type ids that
// are relative to the working directory, as Stencil's addToLibrary makes them.
import { join, relative, resolve, sep } from 'node:path';

export const fixtureVersions = {
  timestamp: '2026-11-26T09:41:07',
  compiler: { name: '@stencil/core', version: '4.44.0', typescriptVersion: '5.8.3' },
};

export const fixtureSubComponentOf = {
  'md-widget': null,
  'md-widget-item': 'md-widget',
  'md-plain': null,
};

/**
 * Core source files the target reads to collect the local types that listed
 * declarations depend on, keyed by absolute path. `WidgetChangeDetail` names
 * `WidgetChangeSource` (same file, absent from Stencil's type library), which
 * names `WidgetSourceKind` (imported through the `utils` barrel's re-export).
 * `MdWidgetItem` is a class and `Date` a global: neither is a listed type.
 */
export function fixtureSources({ rootDir }) {
  return {
    [join(rootDir, 'src/components/md-widget/md-widget.tsx')]: [
      "import { Component, Event, EventEmitter, Prop, h } from '@stencil/core';",
      "import { WidgetSourceKind, type WidgetOption, WidgetVariant } from '../../utils';",
      "import { MdWidgetItem } from '../md-widget-item/md-widget-item';",
      '',
      '/**',
      ' * How the value changed.',
      ' * @since never',
      ' */',
      'export type WidgetChangeSource =',
      "  | 'pointer'",
      '  | WidgetSourceKind',
      '',
      '/** Commit payload. */',
      'export interface WidgetChangeDetail {',
      '  previous: string | null;',
      '  value: string | null;',
      '  source: WidgetChangeSource;',
      '  at: Date;',
      '}',
      '',
      'export interface WidgetInputDetail {',
      '  value: string;',
      '  item?: MdWidgetItem;',
      '}',
      '',
      "@Component({ tag: 'md-widget', shadow: true })",
      'export class MdWidget {',
      '  /** Matches /[{]/ without unbalancing anything. */',
      '  private pattern = /[{]/;',
      '}',
      '',
    ].join('\r\n'),
    [join(rootDir, 'src/components/md-widget-item/md-widget-item.tsx')]: 'export class MdWidgetItem {}\n',
    [join(rootDir, 'src/utils/index.ts')]: "export * from './widget-types';\n",
    [join(rootDir, 'src/utils/widget-types.ts')]: [
      '/** Visual variants. */',
      "export type WidgetVariant = 'filled' | 'outlined';",
      '',
      '/** One option. */',
      'export interface WidgetOption {',
      '  label: string;',
      '  value: string;',
      '}',
      '',
      '/** Non-pointer change sources. */',
      'export enum WidgetSourceKind {',
      "  Keyboard = 'keyboard',",
      "  Script = 'script',",
      '}',
      '',
      'export type UnusedType = number;',
      '',
    ].join('\n'),
  };
}

/** Stencil's id: `relative(process.cwd(), path)::Name`, or `node_modules::Name`. */
function stencilId(cwd, file, name) {
  const path = relative(cwd, file).split(sep).join('/');
  return path.startsWith('node_modules') ? `node_modules::${name}` : `${path}::${name}`;
}

/** @param {{ rootDir: string, cwd: string }} options rootDir is Core's absolute Stencil rootDir. */
export function jsonDocsFixture({ rootDir, cwd }) {
  const repository = resolve(rootDir, '../..');
  const widgetDir = join(rootDir, 'src/components/md-widget');
  const widgetFile = join(widgetDir, 'md-widget.tsx');
  const itemDir = join(rootDir, 'src/components/md-widget-item');
  const itemFile = join(itemDir, 'md-widget-item.tsx');
  const plainDir = join(rootDir, 'src/components/md-plain');
  const typesFile = join(rootDir, 'src/utils/widget-types.ts');
  const dependencyFile = join(repository, 'node_modules/.pnpm/floating-thing@2.0.0/node_modules/floating-thing/index.d.ts');
  const id = (file, name) => stencilId(cwd, file, name);
  const location = (file) => ({
    dirPath: join(file, '..'),
    fileName: file.slice(file.lastIndexOf(sep) + 1),
    filePath: relative(rootDir, file),
    readmePath: join(file, '..', 'readme.md'),
    usagesDir: join(file, '..', 'usage'),
  });

  const typeLibrary = {
    [id(typesFile, 'WidgetVariant')]: {
      declaration: '"filled" | "outlined"',
      docstring: 'Visual variants.',
      path: relative(cwd, typesFile),
    },
    [id(widgetFile, 'WidgetChangeDetail')]: {
      declaration: 'export interface WidgetChangeDetail {\r\n  previous: string | null;\r\n  value: string | null;\r\n  source: WidgetChangeSource;\r\n  at: Date;\r\n}',
      docstring: 'Commit payload.',
      path: relative(cwd, widgetFile),
    },
    [id(typesFile, 'UnusedType')]: {
      declaration: 'export type UnusedType = number;',
      docstring: 'Referenced by no member, so it is dropped.',
      path: relative(cwd, typesFile),
    },
    [id(widgetFile, 'WidgetInputDetail')]: {
      declaration: 'export interface WidgetInputDetail {\n  value: string;\n  item?: MdWidgetItem;\n}',
      docstring: '',
      path: relative(cwd, widgetFile),
    },
    [id(typesFile, 'WidgetOption')]: {
      declaration: 'export interface WidgetOption {\n  label: string;\n  value: string;\n}',
      docstring: 'One option.',
      path: relative(cwd, typesFile),
    },
  };
  // Stencil adds a dependency to the library only when its cwd-relative path
  // does not start with node_modules, so this entry exists for some cwds only.
  const dependencyId = id(dependencyFile, 'Placement');
  if (!dependencyId.startsWith('node_modules::')) {
    typeLibrary[dependencyId] = { declaration: '"bottom" | "top"', docstring: '', path: relative(cwd, dependencyFile) };
  }

  const widget = {
    ...location(widgetFile),
    encapsulation: 'shadow',
    tag: 'md-widget',
    readme: '# md-widget\r\n\r\nReadme prose that must not be emitted.\r\n',
    docs: 'A widget for the metadata tests.\r\nIts contrast meets WCAG 2.2 SC 1.4.11.',
    docsTags: [{ name: 'slot', text: 'leading-icon - Leading icon' }],
    overview: 'A widget for the metadata tests.',
    usage: { basic: '<md-widget></md-widget>' },
    props: [
      {
        name: 'variant',
        type: '"filled" | "outlined"',
        complexType: {
          original: 'WidgetVariant',
          resolved: '"filled" | "outlined"',
          references: {
            WidgetVariant: { location: 'import', path: '../../utils/widget-types', id: id(typesFile, 'WidgetVariant'), referenceLocation: 'WidgetVariant' },
          },
        },
        mutable: false,
        attr: 'variant',
        reflectToAttr: true,
        docs: 'Visual variant.',
        docsTags: [],
        default: "'filled'",
        values: [{ value: 'outlined', type: 'string' }, { value: 'filled', type: 'string' }],
        optional: false,
        required: false,
        getter: false,
        setter: false,
      },
      {
        name: 'label',
        type: 'string | undefined',
        complexType: { original: 'string', resolved: 'string | undefined', references: {} },
        mutable: false,
        attr: 'label',
        reflectToAttr: false,
        docs: 'Visible label.\r\nAlso the accessible name.',
        docsTags: [{ name: 'example', text: 'label="Name"' }],
        values: [{ type: 'undefined' }, { type: 'string' }],
        optional: true,
        required: false,
        getter: false,
        setter: false,
      },
      {
        name: 'options',
        type: '{ label: string; value: string; }[]',
        complexType: {
          original: 'WidgetOption[]',
          resolved: '{ label: string; value: string; }[]',
          references: {
            WidgetOption: { location: 'import', path: '../../utils/widget-types', id: id(typesFile, 'WidgetOption'), referenceLocation: 'WidgetOption' },
          },
        },
        mutable: false,
        // No attr: a property-only member.
        reflectToAttr: false,
        docs: 'Options, set as a property.',
        docsTags: [],
        default: '[]',
        values: [{ type: '{ label: string; value: string; }[]' }],
        optional: false,
        required: false,
        getter: false,
        setter: false,
      },
      {
        name: 'value',
        type: 'null | string',
        complexType: { original: 'string | null', resolved: 'null | string', references: {} },
        mutable: true,
        attr: 'value',
        reflectToAttr: false,
        docs: 'Current value.',
        docsTags: [],
        default: 'null',
        values: [{ type: 'string' }, { type: 'null' }],
        optional: false,
        required: false,
        getter: false,
        setter: false,
      },
      {
        name: 'checked',
        type: 'boolean',
        complexType: { original: 'boolean', resolved: 'boolean', references: {} },
        mutable: true,
        attr: 'checked',
        reflectToAttr: true,
        docs: 'Whether the widget\ris checked (a lone CR).',
        docsTags: [],
        default: 'false',
        values: [{ type: 'boolean' }],
        optional: false,
        required: false,
        getter: false,
        setter: false,
      },
      {
        name: 'placement',
        type: '"bottom" | "top"',
        complexType: {
          original: 'Placement',
          resolved: '"bottom" | "top"',
          references: { Placement: { location: 'import', path: 'floating-thing', id: dependencyId, referenceLocation: 'Placement' } },
        },
        mutable: false,
        attr: 'placement',
        reflectToAttr: false,
        docs: 'Popup placement.',
        docsTags: [{ name: 'deprecated' }],
        default: "'bottom'",
        deprecation: '',
        values: [{ value: 'top', type: 'string' }, { value: 'bottom', type: 'string' }],
        optional: false,
        required: false,
        getter: false,
        setter: false,
      },
    ],
    methods: [
      {
        name: 'select',
        returns: { type: 'Promise<boolean>', docs: 'Whether the value changed.' },
        complexType: {
          signature: '(value: string, emit?: boolean) => Promise<boolean>',
          parameters: [
            { name: 'value', type: 'string', docs: 'The option value.' },
            { name: 'emit', type: 'boolean | undefined', docs: 'Whether to fire mdChange.' },
          ],
          references: { Promise: { location: 'global', id: 'global::Promise' } },
          return: 'Promise<boolean>',
        },
        signature: 'select(value: string, emit?: boolean) => Promise<boolean>',
        // Source order, not alphabetical: the target must keep it.
        parameters: [
          { name: 'value', type: 'string', docs: 'The option value.' },
          { name: 'emit', type: 'boolean | undefined', docs: 'Whether to fire mdChange.' },
        ],
        docs: 'Selects an option.',
        docsTags: [{ name: 'returns', text: 'Whether the value changed.' }],
      },
      {
        name: 'clear',
        returns: { type: 'Promise<void>', docs: '' },
        complexType: {
          signature: '() => Promise<void>',
          parameters: [],
          references: { Promise: { location: 'global', id: 'global::Promise' } },
          return: 'Promise<void>',
        },
        signature: 'clear() => Promise<void>',
        parameters: [],
        docs: 'Clears the value.',
        docsTags: [{ name: 'deprecated', text: 'Use select instead.' }],
        deprecation: 'Use select instead.',
      },
      // Verbatim from Stencil 4.44.0's JsonDocs for awc-number-field: the
      // parameter `type` is "number", so only the signature shows `times?`.
      {
        name: 'stepUp',
        returns: { type: 'Promise<void>', docs: '' },
        complexType: {
          signature: '(times?: number) => Promise<void>',
          parameters: [{ name: 'times', type: 'number', docs: '' }],
          references: { Promise: { location: 'global', id: 'global::Promise' } },
          return: 'Promise<void>',
        },
        signature: 'stepUp(times?: number) => Promise<void>',
        parameters: [{ name: 'times', type: 'number', docs: '' }],
        docs: 'Step up by `step` (× `times`), snapping/clamping like an arrow press.',
        docsTags: [],
      },
    ],
    events: [
      {
        event: 'mdInput',
        detail: '{ value: string; }',
        bubbles: true,
        cancelable: false,
        composed: true,
        complexType: {
          original: 'WidgetInputDetail',
          resolved: '{ value: string; }',
          references: { WidgetInputDetail: { location: 'local', path: widgetFile, id: id(widgetFile, 'WidgetInputDetail') } },
        },
        docs: 'Fires on every keystroke.',
        docsTags: [],
      },
      {
        event: 'mdChange',
        detail: '{ previous: string | null; value: string | null; }',
        bubbles: true,
        cancelable: true,
        composed: false,
        complexType: {
          original: 'WidgetChangeDetail',
          resolved: '{ previous: string | null; value: string | null; }',
          references: { WidgetChangeDetail: { location: 'local', path: widgetFile, id: id(widgetFile, 'WidgetChangeDetail') } },
        },
        docs: 'Fires on commit.',
        docsTags: [],
      },
    ],
    listeners: [{ event: 'keydown', capture: false, passive: false }],
    styles: [{ name: '--md-widget-color', docs: 'Accent color.', annotation: 'prop', mode: undefined }],
    slots: [{ name: 'leading-icon', docs: 'Leading icon' }, { name: '', docs: 'The default slot' }],
    parts: [{ name: 'container', docs: '' }],
    customStates: [{ name: 'checked', initialValue: false, docs: '' }],
    dependents: ['md-plain'],
    dependencies: ['md-widget-item'],
    dependencyGraph: { 'md-widget': ['md-widget-item'] },
  };

  const item = {
    ...location(itemFile),
    encapsulation: 'scoped',
    tag: 'md-widget-item',
    readme: '',
    docs: '',
    docsTags: [],
    usage: {},
    props: [
      {
        name: 'selected',
        type: 'boolean',
        complexType: { original: 'boolean', resolved: 'boolean', references: {} },
        mutable: true,
        attr: 'selected',
        reflectToAttr: true,
        docs: 'Set by the parent.',
        docsTags: [],
        default: 'false',
        values: [{ type: 'boolean' }],
        optional: false,
        required: false,
        getter: true,
        setter: true,
      },
      {
        name: 'key',
        type: 'string',
        complexType: { original: 'string', resolved: 'string', references: {} },
        mutable: false,
        attr: 'key',
        reflectToAttr: false,
        docs: 'Required identity.',
        docsTags: [],
        values: [{ type: 'string' }],
        optional: false,
        required: true,
        getter: false,
        setter: false,
      },
    ],
    methods: [],
    events: [],
    listeners: [],
    styles: [],
    slots: [{ name: '', docs: 'The default slot' }],
    parts: [],
    customStates: [],
    dependents: ['md-widget'],
    dependencies: [],
    dependencyGraph: { 'md-widget': ['md-widget-item'] },
  };

  const plain = {
    dirPath: plainDir,
    fileName: 'md-plain.tsx',
    filePath: relative(rootDir, join(plainDir, 'md-plain.tsx')),
    readmePath: join(plainDir, 'readme.md'),
    usagesDir: join(plainDir, 'usage'),
    encapsulation: 'none',
    tag: 'md-plain',
    readme: '',
    docs: 'Plain element.',
    docsTags: [{ name: 'deprecated', text: 'Use md-widget.' }],
    deprecation: 'Use md-widget.',
    usage: {},
    props: [],
    methods: [],
    events: [],
    listeners: [],
    styles: [],
    slots: [],
    parts: [],
    customStates: [],
    dependents: [],
    dependencies: ['md-widget'],
    dependencyGraph: { 'md-plain': ['md-widget'] },
  };

  return {
    timestamp: fixtureVersions.timestamp,
    compiler: { ...fixtureVersions.compiler },
    // Unsorted on purpose.
    components: [item, widget, plain],
    typeLibrary,
  };
}
