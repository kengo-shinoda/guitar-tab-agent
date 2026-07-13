interface TabOutputProps {
  readonly tab: string;
}

export function TabOutput({ tab }: TabOutputProps) {
  return (
    <pre id="tab-output" aria-live="polite">
      {tab}
    </pre>
  );
}
