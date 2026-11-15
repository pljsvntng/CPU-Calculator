import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../App'

// Actual Recharts rendering is covered by phase7 and responsive browser checks.
vi.mock('../components/comparison/PerformanceCharts', () => ({ default: ({ metric }: { metric: string }) => <div data-testid="chart-metric">{metric}</div> }))
afterEach(() => vi.restoreAllMocks())
const click = (name: string) => fireEvent.click(name.startsWith('Include ') ? screen.getByRole('checkbox', { name: new RegExp('^' + name) }) : screen.getByRole('button', { name }))
const edit = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } })
function open() { render(<MemoryRouter initialEntries={['/compare']}><App /></MemoryRouter>) }
function twoProcesses(bursts = [2,2]) {
  for (const index of [1,2]) {
    if (index === 2) click('Add Crewmate (Add Process)')
    edit(`P${index} arrival time`, '0'); edit(`P${index} burst time`, String(bursts[index-1])); edit(`P${index} priority`, index === 1 ? '2' : '1')
  }
}
async function run(name = 'RUN ALL ALGORITHMS', count = 8) {
  click(name)
  await waitFor(() => expect(screen.getByRole('status', { name:'Comparison status' })).toHaveTextContent(`${count} of ${count} selected algorithms calculated successfully.`), { timeout: 10000 })
}

describe('complete comparison workspace', { timeout: 30000 }, () => {
  it('defaults to eight policies and renders eight real charts, process tables, MLFQ queues, formulas and pair analysis', async () => {
    open(); twoProcesses(); await run()
    const summary = screen.getByRole('table', { name:'Successful results from one shared dataset' })
    expect(within(summary).getAllByRole('row')).toHaveLength(9)
    expect(document.querySelectorAll('.scheduling-gantt-svg')).toHaveLength(8)
    expect(document.querySelectorAll('.comparison-process-results table')).toHaveLength(8)
    expect(document.querySelectorAll('.queue-timeline')).toHaveLength(3)
    for (const algorithm of ['FCFS','SJF','SRTF','RR','NPP','PP','MLQ','MLFQ']) {
      const card = screen.getByRole('article', { name:`${algorithm} calculated results` })
      expect(within(card).getByRole('table', { name:`${algorithm} calculated process results` })).toHaveTextContent('ST')
      expect(within(card).getByRole('group', { name:`${algorithm} Gantt chart` })).toBeInTheDocument()
    }
    const fcfs = screen.getByRole('article', { name:'FCFS calculated results' })
    fireEvent.click(within(fcfs).getByText('Calculate P1', { exact:true }))
    expect(within(fcfs).getByText('WT = 2 − 2')).toBeVisible()
    fireEvent.click(screen.getByText('Inspect 28 algorithm pair comparisons'))
    const pairs = screen.getByRole('table', { name:'Calculated algorithm pair classifications' })
    expect(pairs).toHaveTextContent('Identical Results')
    expect(pairs).toHaveTextContent('Same Average Metrics')
    const ids = [...document.querySelectorAll('[id]')].map(element => element.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('compares a selected process, highlights matches and differences, sorts metrics and switches the visual metric', async () => {
    open(); twoProcesses(); await run()
    edit('Process to compare','P2')
    const table = screen.getByRole('table', { name:'P2 across selected algorithms' })
    expect(within(table).getAllByRole('row')).toHaveLength(9)
    expect(table.querySelectorAll('[data-match="All match"]').length).toBeGreaterThan(0)
    expect(table.querySelectorAll('[data-match^="Matches"]').length).toBeGreaterThan(0)
    const report = screen.getByRole('table', { name:'Successful results from one shared dataset' })
    fireEvent.click(within(report).getByRole('button', { name:/CPU utilization/ }))
    expect(within(report).getByRole('columnheader', { name:/CPU utilization/ })).toHaveAttribute('aria-sort','ascending')
    fireEvent.click(within(report).getByRole('button', { name:/CPU utilization/ }))
    expect(within(report).getByRole('columnheader', { name:/CPU utilization/ })).toHaveAttribute('aria-sort','descending')
    edit('Metric to visualize','throughput')
    expect(await screen.findByTestId('chart-metric')).toHaveTextContent('throughput')
    expect(screen.getByRole('region', { name:'Algorithm Performance Analysis' })).toHaveTextContent('All algorithms tie; no unique winner.')
  })

  it('preserves inputs while selecting policies, hides irrelevant fields and recomputes RR alone after quantum changes', async () => {
    open(); twoProcesses([5,2]); click('Deselect all')
    click('Include FCFS'); click('Include RR')
    expect(screen.getByLabelText('P1 burst time')).toHaveValue(5)
    expect(screen.queryByLabelText('P1 priority')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('P1 queue assignment')).not.toBeInTheDocument()
    await run('RUN COMPARISON',2)
    const fcfsBefore = screen.getByRole('table', { name:'FCFS calculated process results' }).textContent
    const rrBefore = screen.getByRole('table', { name:'RR calculated process results' }).textContent
    edit('Time quantum q','20')
    expect(screen.getByRole('button', { name:'Export comparison CSV' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name:'Play' }).every(button => (button as HTMLButtonElement).disabled)).toBe(true)
    await run('RUN COMPARISON',2)
    expect(screen.getByRole('table', { name:'FCFS calculated process results' }).textContent).toBe(fcfsBefore)
    expect(screen.getByRole('table', { name:'RR calculated process results' }).textContent).not.toBe(rrBefore)
    expect(document.querySelectorAll('#comparison-result-RR [data-gantt-segment]')).toHaveLength(2)
    expect(screen.getByRole('button', { name:'Export comparison CSV' })).toBeEnabled()
  })

  it('validates empty shared input and invalid settings, retains advanced JSON errors per algorithm', async () => {
    open(); click('RUN ALL ALGORITHMS')
    expect(screen.getByRole('alert')).toHaveTextContent('Correct the highlighted inputs')
    expect(screen.getByLabelText('P1 arrival time')).toHaveAttribute('aria-invalid','true')
    twoProcesses(); edit('Time quantum q','0'); click('RUN ALL ALGORITHMS')
    expect(screen.getByText(/RR: Time quantum must/)).toBeInTheDocument()
    edit('Time quantum q','2')
    click('Deselect all'); click('Include FCFS'); click('Include RR')
    fireEvent.click(screen.getByText('Advanced JSON configuration for RR'))
    edit('Configuration for RR','{"algorithm":"RR"}')
    click('RUN COMPARISON')
    await waitFor(() => expect(screen.getByRole('status', { name:'Comparison status' })).toHaveTextContent('1 of 2 selected algorithms calculated successfully.'))
    expect(screen.getByRole('alert')).toHaveTextContent('RR:')
    expect(screen.getByRole('alert')).toHaveTextContent('quantum')
    expect(document.querySelectorAll('.scheduling-gantt-svg')).toHaveLength(1)
    expect(screen.queryByRole('article', { name:'RR calculated results' })).not.toBeInTheDocument()
  })

  it('edits the existing MLFQ queue policy, demotion and preemption controls without changing shared processes', async () => {
    open(); twoProcesses()
    fireEvent.click(screen.getByText('MLFQ · Multilevel Feedback Queue', { exact:true }))
    await screen.findByLabelText('Queue 2 scheduling policy')
    edit('Queue 2 scheduling policy','PP')
    edit('Queue 2 demotion rule','service')
    edit('Queue 2 CPU service budget','3')
    expect(screen.getByLabelText('P1 burst time')).toHaveValue(2)
    expect(screen.getByLabelText('Preempt lower-priority queues')).toBeChecked()
    expect(screen.getByLabelText('Queue 2 scheduling policy')).toHaveValue('PP')
    expect(screen.getByLabelText('Queue 2 CPU service budget')).toHaveValue(3)
  })
})
