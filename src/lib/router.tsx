import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

interface ParsedLocation {
  pathname: string;
  searchParams: URLSearchParams;
}

function parseHashLocation(): ParsedLocation {
  if (typeof window === "undefined") {
    return { pathname: "/", searchParams: new URLSearchParams() };
  }
  const rawHash = window.location.hash.replace(/^#/, "");
  const effective = rawHash || window.location.pathname + window.location.search || "/";
  const normalized = effective.startsWith("/") ? effective : `/${effective}`;
  const [rawPath, rawQuery = ""] = normalized.split("?");
  const pathname = rawPath === "" || rawPath === "/index.html" ? "/" : rawPath;
  return {
    pathname,
    searchParams: new URLSearchParams(rawQuery),
  };
}

interface RouterContextValue {
  pathname: string;
  searchParams: URLSearchParams;
  navigate: (href: string) => void;
}

const RouterContext = createContext<RouterContextValue>({
  pathname: "/",
  searchParams: new URLSearchParams(),
  navigate: () => {},
});

export function RouterProvider({ children }: { children: React.ReactNode }) {
  const [loc, setLoc] = useState<ParsedLocation>(() => parseHashLocation());

  useEffect(() => {
    const onHashChange = () => {
      setLoc(parseHashLocation());
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const navigate = useCallback((href: string) => {
    const normalized = href.startsWith("/") ? href : `/${href}`;
    window.location.hash = `#${normalized}`;
    setLoc(parseHashLocation());
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, []);

  const value = useMemo<RouterContextValue>(
    () => ({
      pathname: loc.pathname,
      searchParams: loc.searchParams,
      navigate,
    }),
    [loc.pathname, loc.searchParams, navigate]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useAppPathname(): string {
  return useContext(RouterContext).pathname;
}

export function useAppSearchParams(): URLSearchParams {
  return useContext(RouterContext).searchParams;
}

export function useAppNavigate(): (href: string) => void {
  return useContext(RouterContext).navigate;
}

export interface AppLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
}

export function AppLink({ href, onClick, children, ...rest }: AppLinkProps) {
  const navigate = useAppNavigate();
  const normalized = href.startsWith("/") ? href : `/${href}`;

  return (
    <a
      href={`#${normalized}`}
      onClick={(e) => {
        if (onClick) onClick(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
          return;
        }
        e.preventDefault();
        navigate(normalized);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
