import { useEffect, useMemo, useRef, useState } from "react";
import { Header } from "../components/Header";
import { Footer } from "../components/Footer";
import { ChannelBadge } from "../components/ChannelBadge";
import { useDarkMode } from "../hooks/useDarkMode";
import { useMeta } from "../hooks/useMeta";
import { useReleases } from "../hooks/useReleases";
import { trackEvent } from "../lib/analytics";
import faqItems from "../data/faq.json";
import {
  checkFlutterDartCompatibility,
  filterFlutterVersions,
  getDartVersionForFlutter,
  getDartVersions,
  getFlutterVersionsForDart,
  getLatestStableRelease,
  sortReleasesForCompatibility,
} from "../lib/compatibility";
import type { Channel, Release } from "../types/release";

const TITLE = "Flutter & Dart Compatibility Checker | FlutterReleases";
const DESCRIPTION =
  "Check which Dart SDK version ships with any Flutter release and find Flutter versions compatible with a specific Dart version.";

type Mode = "flutter-to-dart" | "dart-to-flutter";
const installedSdkHelp = faqItems.find(item => item.id === "installed-sdk-versions");
type ChannelFilter = Channel | "all" | "prerelease";

const CHANNEL_FILTERS: { label: string; value: ChannelFilter }[] = [
  { label: "Stable", value: "stable" },
  { label: "All", value: "all" },
  { label: "Beta", value: "beta" },
  { label: "Dev / Prerelease", value: "prerelease" },
];

function formatDate(dateStr: string) {
  if (!dateStr) return "Unknown";
  return new Date(dateStr).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function releaseHref(release: Release) {
  return `/release/${release.version}/`;
}

function trackResultRelease(release: Release, mode: Mode) {
  trackEvent("Checker Release Click", {
    version: release.version,
    mode,
    location: "checker_result",
  });
}

function FieldLabel({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-xs font-medium mb-2"
      style={{ color: "var(--text-muted)" }}
    >
      {children}
    </label>
  );
}

function TextInput({
  id,
  value,
  onChange,
  placeholder,
  list,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  list?: string;
}) {
  return (
    <input
      id={id}
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onInput={(event) => onChange(event.currentTarget.value)}
      placeholder={placeholder}
      aria-label={placeholder}
      list={list}
      className="w-full rounded-md border px-3 py-2 text-sm outline-none transition-colors duration-150"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border)",
        color: "var(--text-primary)",
      }}
      onFocus={(event) => (event.currentTarget.style.borderColor = "var(--accent)")}
      onBlur={(event) => (event.currentTarget.style.borderColor = "var(--border)")}
    />
  );
}

function ReleaseResults({
  dartVersion,
  releases,
}: {
  dartVersion: string;
  releases: Release[];
}) {
  if (!dartVersion.trim()) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        Select a Dart SDK version to see every Flutter release that bundles it.
      </p>
    );
  }

  if (!releases.length) {
    return (
      <p className="text-sm" style={{ color: "var(--text-muted)" }}>
        No Flutter release in releases.json bundles Dart {dartVersion}.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
        Flutter releases that bundle Dart {dartVersion}
      </h2>
      <div className="overflow-x-auto border rounded-lg" style={{ borderColor: "var(--border)" }}>
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr
              className="text-xs font-medium uppercase tracking-wider"
              style={{ color: "var(--text-muted)", backgroundColor: "var(--bg-subtle)" }}
            >
              <th className="text-left px-4 py-3">Flutter</th>
              <th className="text-left px-4 py-3">Channel</th>
              <th className="text-left px-4 py-3">Released</th>
              <th className="text-left px-4 py-3">Release</th>
            </tr>
          </thead>
          <tbody>
            {releases.map((release) => (
              <tr key={`${release.version}-${release.channel}`} className="border-b" style={{ borderColor: "var(--border)" }}>
                <td className="px-4 py-3 mono text-sm" style={{ color: "var(--text-primary)" }}>
                  Flutter {release.version}
                </td>
                <td className="px-4 py-3">
                  <ChannelBadge channel={release.channel} />
                </td>
                <td className="px-4 py-3 text-sm" style={{ color: "var(--text-secondary)" }}>
                  {formatDate(release.releasedAt)}
                </td>
                <td className="px-4 py-3">
                  <a href={releaseHref(release)} onClick={() => trackResultRelease(release, "dart-to-flutter")} className="text-sm" style={{ color: "var(--accent)" }}>
                    View release
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CompatibilityResult({
  flutterVersion,
  dartVersion,
  result,
}: {
  flutterVersion: string;
  dartVersion: string;
  result: ReturnType<typeof checkFlutterDartCompatibility>;
}) {
  const tone = result.compatible
    ? {
        borderColor: "var(--stable-text)",
        backgroundColor: "var(--stable-bg)",
        color: "var(--stable-text)",
        label: "Compatible",
      }
    : {
        borderColor: "var(--hotfix-text)",
        backgroundColor: "var(--hotfix-bg)",
        color: "var(--hotfix-text)",
        label: "Not compatible",
      };

  return (
    <section
      className="rounded-lg border p-4 transition-all duration-300 animate-in fade-in zoom-in-95"
      style={{
        borderColor: tone.borderColor,
        backgroundColor: "var(--bg-surface)",
        boxShadow: `0 0 0 1px ${tone.borderColor}`,
      }}
      aria-live="polite"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="rounded-full px-2.5 py-1 text-xs font-semibold"
          style={{ backgroundColor: tone.backgroundColor, color: tone.color }}
        >
          {tone.label}
        </span>
        <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
          Compatibility result
        </h2>
      </div>
      <p className="text-sm mt-2" style={{ color: "var(--text-secondary)" }}>
        {result.compatible
          ? `Compatible: Flutter ${flutterVersion} ships with Dart ${dartVersion}.`
          : `Not the Dart SDK bundled with this Flutter release.`}
      </p>
      {result.flutterRelease && (
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Flutter release
            </dt>
            <dd className="mono text-sm mt-1" style={{ color: "var(--text-primary)" }}>
              {result.flutterRelease.version}
            </dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Bundled Dart
            </dt>
            <dd className="mono text-sm mt-1" style={{ color: "var(--text-primary)" }}>
              {result.bundledDartVersion || "Unavailable"}
            </dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Entered Dart
            </dt>
            <dd className="mono text-sm mt-1" style={{ color: "var(--text-primary)" }}>
              {dartVersion}
            </dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Channel
            </dt>
            <dd className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              <ChannelBadge channel={result.flutterRelease.channel} />
            </dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Released
            </dt>
            <dd className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
              {formatDate(result.flutterRelease.releasedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-xs" style={{ color: "var(--text-muted)" }}>
              Release details
            </dt>
            <dd className="text-sm mt-1">
              <a href={releaseHref(result.flutterRelease)} onClick={() => result.flutterRelease && trackResultRelease(result.flutterRelease, "flutter-to-dart")} style={{ color: "var(--accent)" }}>
                View release
              </a>
            </dd>
          </div>
        </dl>
      )}
      {!result.compatible && (
        <div className="text-sm mt-3 space-y-2" style={{ color: "var(--text-secondary)" }}>
          <p>
            Flutter {flutterVersion} bundles{" "}
            <strong style={{ color: "var(--text-primary)" }}>
              {result.bundledDartVersion || "an unavailable Dart version"}
            </strong>
            . Flutter releases ship with a specific Dart SDK; this checker does not imply
            arbitrary Dart SDK versions can be swapped into a Flutter installation.
          </p>
          {result.dartReleases.length > 0 && (
            <p>
              Dart {dartVersion} appears in{" "}
              {result.dartReleases.slice(0, 4).map((release, index) => (
                <span key={release.version}>
                  {index > 0 ? ", " : ""}
                  <a href={releaseHref(release)} onClick={() => trackResultRelease(release, "flutter-to-dart")} style={{ color: "var(--accent)" }}>
                    Flutter {release.version}
                  </a>
                </span>
              ))}
              {result.dartReleases.length > 4 ? " and more releases" : ""}.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default function FlutterVersionCheckerPage() {
  const { releases, loading, error } = useReleases();
  const { dark, toggle } = useDarkMode();
  const [mode, setMode] = useState<Mode>("flutter-to-dart");
  const [channel, setChannel] = useState<ChannelFilter>("stable");
  const [flutterQuery, setFlutterQuery] = useState("");
  const [dartQuery, setDartQuery] = useState("");
  const trackedFlutterLookup = useRef<string | null>(null);
  const trackedDartLookup = useRef<string | null>(null);
  const trackedCompatibility = useRef<string | null>(null);
  const initializedDefault = useRef(false);
  const [inputRevision, setInputRevision] = useState(0);

  useMeta(TITLE, DESCRIPTION, "https://flutterreleases.com/tools/flutter-version-checker/");

  const sortedReleases = useMemo(
    () => sortReleasesForCompatibility(releases),
    [releases]
  );
  const latestStable = useMemo(
    () => getLatestStableRelease(releases),
    [releases]
  );
  const flutterOptions = useMemo(
    () => filterFlutterVersions(releases, flutterQuery, channel).slice(0, 80),
    [releases, flutterQuery, channel]
  );
  const dartVersions = useMemo(() => getDartVersions(releases), [releases]);
  const selectedFlutterRelease = useMemo(
    () => getDartVersionForFlutter(releases, flutterQuery),
    [releases, flutterQuery]
  );
  const dartMatches = useMemo(
    () => getFlutterVersionsForDart(releases, dartQuery),
    [releases, dartQuery]
  );
  const stableRows = sortedReleases.filter((release) => release.channel === "stable");
  const prereleaseRows = sortedReleases.filter((release) => release.channel !== "stable");
  const trimmedFlutterQuery = flutterQuery.trim();
  const trimmedDartQuery = dartQuery.trim();
  const compatibilityResult = useMemo(() => {
    if (!trimmedFlutterQuery || !trimmedDartQuery) return undefined;
    return checkFlutterDartCompatibility(releases, trimmedFlutterQuery, trimmedDartQuery);
  }, [releases, trimmedDartQuery, trimmedFlutterQuery]);
  const compatibilityResultKey = compatibilityResult
    ? [
        trimmedFlutterQuery,
        trimmedDartQuery,
        compatibilityResult.bundledDartVersion || "none",
        compatibilityResult.compatible ? "yes" : "no",
        compatibilityResult.dartReleases.length,
      ].join(":")
    : "";
  const showResultPanel =
    mode === "flutter-to-dart" ? Boolean(compatibilityResult) : Boolean(trimmedDartQuery);

  useEffect(() => {
    trackEvent("Version Checker Viewed", {
      default_mode: "flutter-to-dart",
      default_channel: "stable",
    });
  }, []);

  useEffect(() => {
    if (initializedDefault.current || !latestStable) return;
    initializedDefault.current = true;
    setFlutterQuery(latestStable.version);
    setDartQuery(latestStable.dartVersion || "");
  }, [latestStable]);

  useEffect(() => {
    if (!inputRevision || loading || mode !== "flutter-to-dart" || !selectedFlutterRelease) return;
    const key = `${selectedFlutterRelease.version}:${selectedFlutterRelease.dartVersion}`;
    if (trackedFlutterLookup.current === key) return;
    const timer = window.setTimeout(() => {
      trackedFlutterLookup.current = key;
      trackEvent("Version Checker Flutter Lookup", {
        flutter_version: selectedFlutterRelease.version,
        dart_version: selectedFlutterRelease.dartVersion,
        channel: selectedFlutterRelease.channel,
        release_type: selectedFlutterRelease.releaseType,
        mode,
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [inputRevision, loading, mode, selectedFlutterRelease]);

  useEffect(() => {
    if (!inputRevision || loading || mode !== "dart-to-flutter" || !dartQuery.trim() || !dartMatches.length) return;
    const key = `${dartQuery}:${dartMatches.length}`;
    if (trackedDartLookup.current === key) return;
    const timer = window.setTimeout(() => {
      trackedDartLookup.current = key;
      trackEvent("Version Checker Dart Lookup", {
        dart_version: dartQuery,
        result_count: dartMatches.length,
        stable_count: dartMatches.filter((release) => release.channel === "stable").length,
        beta_count: dartMatches.filter((release) => release.channel === "beta").length,
        prerelease_count: dartMatches.filter((release) => release.channel !== "stable" && release.channel !== "beta").length,
        mode,
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [inputRevision, loading, dartMatches, dartQuery, mode]);

  useEffect(() => {
    if (!inputRevision || loading || mode !== "flutter-to-dart" || !compatibilityResult?.flutterRelease) return;
    const flutterRelease = compatibilityResult.flutterRelease;
    const key = compatibilityResultKey;
    if (trackedCompatibility.current === key) return;
    const timer = window.setTimeout(() => {
      trackedCompatibility.current = key;
      trackEvent("Checker Compatibility Check", {
        flutter_version: trimmedFlutterQuery,
        dart_version: dartMatches.length ? trimmedDartQuery : undefined,
        bundled_dart_version: compatibilityResult.bundledDartVersion,
        compatible: compatibilityResult.compatible,
        matching_flutter_count: compatibilityResult.dartReleases.length,
        channel: flutterRelease.channel,
        mode,
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [inputRevision, loading, mode, dartMatches.length, compatibilityResult, compatibilityResultKey, trimmedDartQuery, trimmedFlutterQuery]);

  useEffect(() => {
    if (!inputRevision || loading) return;
    const missingFlutter = mode === "flutter-to-dart" && Boolean(trimmedFlutterQuery) && !selectedFlutterRelease;
    const missingDart = Boolean(trimmedDartQuery) && !dartMatches.length;
    if (!missingFlutter && !missingDart) return;
    const timer = window.setTimeout(() => trackEvent("Checker Lookup Unmatched", {
      mode,
      missing_flutter: missingFlutter,
      missing_dart: missingDart,
      channel,
    }), 700);
    return () => window.clearTimeout(timer);
  }, [inputRevision, loading, mode, channel, trimmedFlutterQuery, trimmedDartQuery, selectedFlutterRelease, dartMatches.length]);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: "var(--bg)" }}>
      <Header dark={dark} onToggleDark={toggle} />
      <main className="flex-1">
        <section className="border-b" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)" }}>
          <div className="max-w-[1200px] mx-auto px-6 py-10">
            <p className="text-xs font-medium uppercase tracking-widest mb-3" style={{ color: "var(--accent)" }}>
              Flutter Dart Compatibility
            </p>
            <h1 className="text-2xl font-bold tracking-tight mb-2" style={{ color: "var(--text-primary)" }}>
              Flutter &amp; Dart Version Compatibility Checker
            </h1>
            <p className="text-sm leading-relaxed max-w-2xl" style={{ color: "var(--text-secondary)" }}>
              Flutter releases bundle a specific Dart SDK. Use this tool to find which
              Dart version ships with a Flutter release, or which Flutter releases include
              a Dart SDK version, using the FlutterReleases dataset.
            </p>
          </div>
        </section>

        <div className="max-w-[1200px] mx-auto px-6 py-8">
          {loading && (
            <div className="flex items-center justify-center py-24">
              <div className="w-5 h-5 rounded-full border-2 border-t-transparent animate-spin" style={{ borderColor: "var(--border)", borderTopColor: "var(--accent)" }} />
            </div>
          )}

          {error && (
            <div className="flex items-center justify-center py-24">
              <p className="text-sm" style={{ color: "var(--text-muted)" }}>{error}</p>
            </div>
          )}

          {!loading && !error && (
            <div className="space-y-10">
              <section
                className="rounded-lg border p-4 md:p-5"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)" }}
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0 max-w-3xl">
                    <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                      Check Flutter and Dart versions
                    </h2>
                    <p className="text-sm mt-1 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                      Stable releases are shown first by default. Switch to All or prerelease
                      channels when you need beta, dev, or main builds.
                    </p>
                  </div>
                  {latestStable && (
                    <a
                      href={releaseHref(latestStable)}
                      className="inline-flex w-fit shrink-0 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150"
                      style={{
                        borderColor: "var(--border)",
                        backgroundColor: "var(--bg-subtle)",
                        color: "var(--accent)",
                      }}
                    >
                      Latest stable: Flutter {latestStable.version}
                    </a>
                  )}
                </div>

                <div className="mt-5">
                  <div className="inline-flex rounded-lg border p-1" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-subtle)" }} role="tablist" aria-label="Checker mode">
                    {[
                      { label: "Flutter → Dart", value: "flutter-to-dart" as const },
                      { label: "Dart → Flutter", value: "dart-to-flutter" as const },
                    ].map((item) => (
                      <button
                        key={item.value}
                        type="button"
                        role="tab"
                        aria-selected={mode === item.value}
                        onClick={() => {
                          setMode(item.value);
                          trackEvent("Version Checker Mode Changed", { mode: item.value });
                        }}
                        className="rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors duration-150"
                        style={
                          mode === item.value
                            ? { backgroundColor: "var(--accent)", color: "#fff" }
                            : { backgroundColor: "transparent", color: "var(--text-secondary)" }
                        }
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className={
                    showResultPanel
                      ? "grid grid-cols-1 lg:grid-cols-[minmax(320px,520px)_minmax(0,1fr)] gap-6 mt-5"
                      : "grid grid-cols-1 gap-6 mt-5 max-w-[520px]"
                  }
                >
                  <div className="space-y-5">
                    {mode === "flutter-to-dart" && (
                      <>
                        <div>
                          <FieldLabel htmlFor="flutter-version-input">Flutter version</FieldLabel>
                          <TextInput
                            id="flutter-version-input"
                            value={flutterQuery}
                            onChange={(value) => {
                              setFlutterQuery(value);
                              setInputRevision((revision) => revision + 1);
                            }}
                            placeholder="Select Flutter version"
                            list="flutter-version-options"
                          />
                          <datalist id="flutter-version-options">
                            {flutterOptions.map((release) => (
                              <option key={`${release.version}-${release.channel}`} value={release.version}>
                                Flutter {release.version} · Dart {release.dartVersion} · {release.channel}
                              </option>
                            ))}
                          </datalist>
                        </div>

                        <div className="pt-1">
                          <p className="text-xs font-medium mb-2" style={{ color: "var(--text-muted)" }}>
                            Channel filter
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {CHANNEL_FILTERS.map((item) => (
                              <button
                                key={item.value}
                                type="button"
                                onClick={() => {
                                  setChannel(item.value);
                                  trackEvent("Version Checker Channel Filter", {
                                    channel: item.value,
                                  });
                                }}
                                className="rounded-md border px-3 py-1.5 text-xs font-medium transition-colors duration-150"
                                style={
                                  channel === item.value
                                    ? { borderColor: "var(--accent)", backgroundColor: "var(--accent)", color: "#fff" }
                                    : { borderColor: "var(--border)", backgroundColor: "transparent", color: "var(--text-secondary)" }
                                }
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    )}

                    <div>
                      <FieldLabel htmlFor="dart-version-input">
                        {mode === "flutter-to-dart" ? "Dart SDK version to compare" : "Dart SDK version"}
                      </FieldLabel>
                      <TextInput
                        id="dart-version-input"
                        value={dartQuery}
                        onChange={(value) => {
                          setDartQuery(value);
                          setInputRevision((revision) => revision + 1);
                        }}
                        placeholder="Select Dart version"
                        list="dart-version-options"
                      />
                      <datalist id="dart-version-options">
                        {dartVersions.map((version) => (
                          <option key={version} value={version}>
                            Dart {version}
                          </option>
                        ))}
                      </datalist>
                    </div>
                  </div>

                  {showResultPanel && (
                    <div className="space-y-4">
                      {mode === "dart-to-flutter" && (
                        <ReleaseResults dartVersion={dartQuery} releases={dartMatches} />
                      )}
                      {mode === "flutter-to-dart" && compatibilityResult && (
                        <CompatibilityResult
                          key={compatibilityResultKey}
                          flutterVersion={trimmedFlutterQuery}
                          dartVersion={trimmedDartQuery}
                          result={compatibilityResult}
                        />
                      )}
                    </div>
                  )}
                </div>
              </section>

              {installedSdkHelp && (
                <section aria-labelledby="installed-sdk-versions">
                  <h2 id="installed-sdk-versions" className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                    {installedSdkHelp.question}
                  </h2>
                  <p className="text-sm mt-2 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                    {installedSdkHelp.answer}
                  </p>
                  <div className="mt-2 text-sm">
                    {installedSdkHelp.links?.map(link => (
                      <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer" className="hover:underline" style={{ color: "var(--accent)" }}>
                        {link.label}
                      </a>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <div className="mb-4">
                  <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                    Stable Flutter and Dart Compatibility
                  </h2>
                  <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
                    Stable Flutter releases and the Dart SDK version bundled with each release.
                  </p>
                </div>
                <CompatibilityTable releases={stableRows} />
              </section>

              <section>
                <div className="mb-4">
                  <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                    Beta and Prerelease Flutter Versions
                  </h2>
                  <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
                    Non-stable releases are listed for completeness when developers need to
                    trace the first Flutter build that included a Dart SDK.
                  </p>
                </div>
                <CompatibilityTable releases={prereleaseRows} />
              </section>

              <section className="rounded-lg border p-4" style={{ borderColor: "var(--border)", backgroundColor: "var(--bg-surface)" }}>
                <h2 className="text-lg font-semibold" style={{ color: "var(--text-primary)" }}>
                  Related Flutter version resources
                </h2>
                <ul className="mt-3 space-y-2 text-sm">
                  <li><a href="/flutter-versions/" style={{ color: "var(--accent)" }}>All Flutter versions</a></li>
                  {latestStable && (
                    <li><a href={releaseHref(latestStable)} style={{ color: "var(--accent)" }}>Flutter {latestStable.version} release</a></li>
                  )}
                  <li><a href="/releases.json" style={{ color: "var(--accent)" }}>Flutter release JSON dataset</a></li>
                </ul>
              </section>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function CompatibilityTable({ releases }: { releases: Release[] }) {
  return (
    <div className="overflow-x-auto border rounded-lg" style={{ borderColor: "var(--border)" }}>
      <table className="w-full min-w-[640px] border-collapse">
        <thead>
          <tr
            className="text-xs font-medium uppercase tracking-wider"
            style={{ color: "var(--text-muted)", backgroundColor: "var(--bg-subtle)" }}
          >
            <th className="text-left px-4 py-3">Flutter</th>
            <th className="text-left px-4 py-3">Dart</th>
            <th className="text-left px-4 py-3">Channel</th>
            <th className="text-left px-4 py-3">Released</th>
          </tr>
        </thead>
        <tbody>
          {releases.map((release) => (
            <tr key={`${release.version}-${release.channel}`} className="border-b" style={{ borderColor: "var(--border)" }}>
              <td className="px-4 py-3">
                <a href={releaseHref(release)} className="mono text-sm font-medium" style={{ color: "var(--accent)" }}>
                  Flutter {release.version}
                </a>
              </td>
              <td className="px-4 py-3 mono text-sm" style={{ color: "var(--text-secondary)" }}>
                {release.dartVersion || "Unavailable"}
              </td>
              <td className="px-4 py-3">
                <ChannelBadge channel={release.channel} />
              </td>
              <td className="px-4 py-3 text-sm" style={{ color: "var(--text-secondary)" }}>
                {formatDate(release.releasedAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
