import { Landing } from './components/Landing'
import { ProfileCheck } from './components/ProfileCheck'
import { GoalStep } from './components/GoalStep'
import { Workspace } from './components/Workspace'
import { StoreProvider, useStore } from './store'

function Screen() {
  const { stage, profile } = useStore()
  if (!profile || stage === 'landing') return <Landing />
  if (stage === 'profile') return <ProfileCheck />
  if (stage === 'goal') return <GoalStep />
  return <Workspace />
}

export function App() {
  return <StoreProvider><Screen /></StoreProvider>
}
