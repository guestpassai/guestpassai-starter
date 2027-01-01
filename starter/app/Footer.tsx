export default function Footer({ children }: { children?: React.ReactNode }) {
  return (
    <footer>
      {children}
      <p>Guest Pass AI, by Home Field. Software help: <a href="mailto:support@homefield.tv">support@homefield.tv</a></p>
    </footer>
  );
}
