import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, fireEvent, act } from '@testing-library/react'
import { Canvas } from '../Canvas'
import { useUIStore } from '../../../store/uiStore'
import { useDiagramStore } from '../../../store/diagramStore'

// Mock Pointer Capture APIs in jsdom
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = vi.fn()
}
if (!Element.prototype.releasePointerCapture) {
  Element.prototype.releasePointerCapture = vi.fn()
}
if (!Element.prototype.hasPointerCapture) {
  Element.prototype.hasPointerCapture = vi.fn(() => false)
}

describe('Canvas rubber-band selection', () => {
  beforeEach(() => {
    useUIStore.setState({
      activeTool: 'pointer',
      selectedIds: [],
      viewport: { x: 0, y: 0, scale: 1 },
      gridEnabled: false,
      snapEnabled: false,
    })
    useDiagramStore.setState({
      diagram: {
        nodes: [
          {
            id: 'node-1',
            type: 'entity-strong',
            x: 100,
            y: 100,
            width: 140,
            height: 44,
            label: 'Entity 1',
          },
        ],
        edges: [],
        aggregations: [],
      },
      past: [],
      future: [],
    })
  })

  it('does not start rubber-band selection on a single click', () => {
    const { container } = render(
      <Canvas onValidationWarning={vi.fn()} warnedEdgeIds={new Set()} />
    )
    const svg = container.querySelector('svg')!

    // Single click: pointerdown then pointerup at (50, 50)
    fireEvent.pointerDown(svg, { button: 0, clientX: 50, clientY: 50 })
    fireEvent.pointerUp(svg, { button: 0, clientX: 50, clientY: 50 })

    // No rubber band rect should exist
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()

    // Subsequent pointermove without mouse buttons pressed (e.buttons = 0)
    fireEvent.pointerMove(svg, { buttons: 0, clientX: 200, clientY: 200 })

    // MUST NOT create or start a rubber band rect!
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()
  })

  it('activates rubber-band selection when dragged past the threshold with button held', () => {
    const { container } = render(
      <Canvas onValidationWarning={vi.fn()} warnedEdgeIds={new Set()} />
    )
    const svg = container.querySelector('svg')!

    const createPointerEvent = (type: string, props: Partial<PointerEventInit> = {}) => {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: props.clientX ?? 0,
        clientY: props.clientY ?? 0,
        button: props.button ?? 0,
        buttons: props.buttons ?? 1,
      })
      return event
    }

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointerdown', { clientX: 50, clientY: 50, button: 0, buttons: 1 }))
    })

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointermove', { clientX: 52, clientY: 52, buttons: 1 }))
    })
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointermove', { clientX: 200, clientY: 200, buttons: 1 }))
    })
    const rubberBand = svg.querySelector('rect[stroke-dasharray="4 2"]')
    expect(rubberBand).not.toBeNull()

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointerup', { clientX: 200, clientY: 200, button: 0, buttons: 0 }))
    })
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()

    // Node 1 (at 100, 100) should be selected
    expect(useUIStore.getState().selectedIds).toContain('node-1')
  })

  it('clears selection on a single click without Shift', () => {
    useUIStore.setState({ selectedIds: ['node-1'] })

    const { container } = render(
      <Canvas onValidationWarning={vi.fn()} warnedEdgeIds={new Set()} />
    )
    const svg = container.querySelector('svg')!

    fireEvent.pointerDown(svg, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerUp(svg, { button: 0, clientX: 10, clientY: 10 })

    expect(useUIStore.getState().selectedIds).toEqual([])
  })

  it('clears rubber-band state if mouse button is released outside (buttons: 0 on move)', () => {
    const { container } = render(
      <Canvas onValidationWarning={vi.fn()} warnedEdgeIds={new Set()} />
    )
    const svg = container.querySelector('svg')!

    const createPointerEvent = (type: string, props: Partial<PointerEventInit> = {}) => {
      return new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: props.clientX ?? 0,
        clientY: props.clientY ?? 0,
        button: props.button ?? 0,
        buttons: props.buttons ?? 1,
      })
    }

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointerdown', { clientX: 50, clientY: 50, button: 0, buttons: 1 }))
    })

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointermove', { clientX: 150, clientY: 150, buttons: 1 }))
    })
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).not.toBeNull()

    // Simulate pointermove arriving with buttons: 0 (e.g. mouse button was released)
    act(() => {
      svg.dispatchEvent(createPointerEvent('pointermove', { clientX: 160, clientY: 160, buttons: 0 }))
    })

    // Rubber band rect should be cleared immediately
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()
  })

  it('resets rubber-band state on window blur', () => {
    const { container } = render(
      <Canvas onValidationWarning={vi.fn()} warnedEdgeIds={new Set()} />
    )
    const svg = container.querySelector('svg')!

    const createPointerEvent = (type: string, props: Partial<PointerEventInit> = {}) => {
      return new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        clientX: props.clientX ?? 0,
        clientY: props.clientY ?? 0,
        button: props.button ?? 0,
        buttons: props.buttons ?? 1,
      })
    }

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointerdown', { clientX: 50, clientY: 50, button: 0, buttons: 1 }))
    })

    act(() => {
      svg.dispatchEvent(createPointerEvent('pointermove', { clientX: 150, clientY: 150, buttons: 1 }))
    })
    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).not.toBeNull()

    // Trigger window blur
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })

    expect(svg.querySelector('rect[stroke-dasharray="4 2"]')).toBeNull()
  })
})
