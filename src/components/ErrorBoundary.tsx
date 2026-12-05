import { Component, type ReactNode } from 'react'
import { ErrorPage } from '@/pages/public/ErrorPage'

/** Catches render errors so no raw error text reaches the user. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
  }
  render() {
    return this.state.failed ? <ErrorPage /> : this.props.children
  }
}
