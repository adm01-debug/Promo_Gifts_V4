import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AdminWorkflowsPage from '../AdminWorkflowsPage';

vi.mock('@/components/workflows/WorkflowCanvas', () => ({ WorkflowCanvas: () => null }));
vi.mock('@/components/seo/PageSEO', () => ({ PageSEO: () => null }));

describe('AdminWorkflowsPage', () => {
  it('avisa que os fluxos não são gravados nem executados', () => {
    render(<AdminWorkflowsPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('não são gravados nem executados');
  });
});
