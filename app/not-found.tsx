import Link from "next/link";

export default function NotFound() {
  return (
    <main className="notfound">
      <div className="notfound-inner">
        <p className="notfound-code">404</p>
        <h1>This frame never developed.</h1>
        <p>The page you were looking for isn&rsquo;t here.</p>
        <Link className="notfound-link" href="/">
          Back to the studio
        </Link>
      </div>
    </main>
  );
}
