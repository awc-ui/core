import React from 'react';
import { createComponent as createStencilComponent } from '@stencil/react-output-target/runtime';

/**
 * Client wrapper factory: the Stencil runtime plus a server-rendered `class`.
 *
 * Since 1.6.2 the Stencil runtime withholds `className` from React and merges it
 * into the live host in a layout effect, so React never wipes the classes Core
 * manages (`hydrated`, `sc-*`, state classes). Effects do not run on the server,
 * which left the application's classes out of the HTML.
 *
 * Here React receives the classes from the first render only. They reach the
 * server HTML and the hydrating render agrees with it. Because that prop never
 * changes for a mounted host, React never rewrites the attribute, and every
 * later change still goes through the Stencil merge.
 */

// Travels through the Stencil and Lit wrappers, which leave unknown props alone.
const INITIAL_CLASS = '__awcInitialClass';

const createElement = (type: any, props: any, ...children: any[]) => {
  if (props == null || !(INITIAL_CLASS in props)) return React.createElement(type, props, ...children);
  const { [INITIAL_CLASS]: initialClass, ...hostProps } = props;
  return React.createElement(type, { ...hostProps, class: initialClass }, ...children);
};

export const createComponent: typeof createStencilComponent = (options: any): any => {
  const Component: any = createStencilComponent({
    ...options,
    // Only the innermost wrapper creates its host through this object.
    react: { ...options.react, createElement },
  });
  const Wrapper = React.forwardRef<unknown, any>((props, ref) => {
    const [initialClass] = React.useState<string | undefined>(() => (props.className ?? props.class) || undefined);
    return React.createElement(Component, {
      ...props,
      ...(initialClass !== undefined && { [INITIAL_CLASS]: initialClass }),
      ref,
    });
  });
  Wrapper.displayName = Component.displayName;
  return Wrapper;
};
