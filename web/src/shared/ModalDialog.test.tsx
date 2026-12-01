import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ModalDialog } from './ModalDialog';

describe('ModalDialog', () => {
  it('renders its title above its children when a title is given', () => {
    const { container } = render(<ModalDialog title="Question 1 of 2" modal={false}><p>Body</p></ModalDialog>);

    expect(container.querySelector('.modal-title')).toHaveTextContent('Question 1 of 2');
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('renders no title element when no title is given', () => {
    const { container } = render(<ModalDialog modal={false}><p>Body</p></ModalDialog>);

    expect(container.querySelector('.modal-title')).toBeNull();
    expect(screen.getByRole('dialog')).toContainElement(screen.getByText('Body'));
  });
});
