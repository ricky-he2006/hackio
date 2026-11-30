import { useLocalSearchParams } from 'expo-router';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { T } from '@/components/ui';
import type { PlanView } from '@/nav';
import { PlanScreen } from '@/screens/plan';
import { useStore } from '@/store';
import { type } from '@/theme';

export default function PlanRoute() {
  const { id, view } = useLocalSearchParams<{ id: string; view: PlanView }>();
  const { S } = useStore();
  const p = S?.plans.find(x => x.id === id);
  if (!p) return (
    <Screen>
      <Titlebar title="Adventure" />
      <Content><T style={type.body15}>This adventure isn’t available. It may have been cancelled or you’re no longer on it.</T></Content>
    </Screen>
  );
  return <PlanScreen p={p} view={view} />;
}
