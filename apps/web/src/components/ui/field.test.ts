import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Field, Input } from './field';

const html = (props: { required?: boolean; hint?: string }) =>
  renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop -- o tipo do Field exige `children`.
    createElement(Field, { label: 'Nome', ...props, children: createElement(Input) }),
  );

describe('Field', () => {
  it('marca o campo obrigatório no rótulo e no controle', () => {
    expect(html({ required: true })).toContain('is-required');
    expect(html({ required: true })).toContain('aria-required="true"');
  });

  it('não marca o campo opcional', () => {
    expect(html({ hint: 'Ajuda' })).not.toContain('required');
  });

  it('mantém a ajuda ligada ao campo obrigatório', () => {
    expect(html({ required: true, hint: 'Ajuda' })).toMatch(/aria-describedby="[^"]+"/);
  });
});
