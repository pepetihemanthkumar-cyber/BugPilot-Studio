"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight, FolderGit2, Loader2, Plus, X } from "lucide-react";

export interface ProjectListItem {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  description: string | null;
  framework: string | null;
  language: string | null;
  repositoryUrl: string | null;
  status: "ACTIVE" | "ARCHIVED";
  createdAt: string;
  organizationName: string;
  issueCount: number;
  activeKeyCount: number;
}

export interface OrganizationOption {
  organizationId: string;
  name: string;
}

interface ProjectsClientProps {
  initialProjects: ProjectListItem[];
  organizations: OrganizationOption[];
}

interface ApiErrorResponse {
  error?: string;
}

export function ProjectsClient({
  initialProjects,
  organizations,
}: ProjectsClientProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectListItem[]>(initialProjects);
  const [modalOpen, setModalOpen] = useState(false);

  const [organizationId, setOrganizationId] = useState(
    organizations[0]?.organizationId ?? "",
  );
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [framework, setFramework] = useState("");
  const [language, setLanguage] = useState("");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function refreshProjects() {
    try {
      const response = await fetch("/api/v1/projects");
    if (!response.ok) return;
    const data = (await response.json()) as {
      projects?: Array<{
        id: string;
        organizationId: string;
        name: string;
        slug: string;
        description: string | null;
        framework: string | null;
        language: string | null;
        repositoryUrl: string | null;
        status: "ACTIVE" | "ARCHIVED";
        createdAt: string;
        organization: { name: string };
        _count: { issues: number; sdkKeys: number };
      }>;
    };
    if (data.projects) {
      setProjects(
        data.projects.map((p) => ({
          id: p.id,
          organizationId: p.organizationId,
          name: p.name,
          slug: p.slug,
          description: p.description,
          framework: p.framework,
          language: p.language,
          repositoryUrl: p.repositoryUrl,
          status: p.status,
          createdAt: p.createdAt,
          organizationName: p.organization.name,
          issueCount: p._count.issues,
          activeKeyCount: p._count.sdkKeys,
        })),
      );
    }
    } catch {
      setErrorMessage("Network error while refreshing projects.");
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/v1/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          name,
          description,
          framework,
          language,
          repositoryUrl,
        }),
      });

      if (!response.ok) {
        const data = (await response.json()) as ApiErrorResponse;
        setErrorMessage(data.error ?? "Unable to create project.");
        return;
      }

      setName("");
      setDescription("");
      setFramework("");
      setLanguage("");
      setRepositoryUrl("");
      setModalOpen(false);
      await refreshProjects();
      router.refresh();
    } catch {
      setErrorMessage("Network error. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border-subtle)] pb-6 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.35em] text-[var(--text-silver)]">
            Applications
          </p>
          <h1 className="editorial-headline mt-2 text-4xl text-white">
            Projects.
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            setErrorMessage(null);
            setModalOpen(true);
          }}
          className="silver-button inline-flex items-center justify-center gap-2 px-5 py-3 text-[11px] font-medium"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New Project</span>
        </button>
      </div>

      {projects.length === 0 ? (
        <div className="frosted-glass flex flex-col items-center justify-center px-8 py-16 text-center">
          <FolderGit2 className="h-6 w-6 text-white/40" aria-hidden="true" />
          <h2 className="editorial-headline mt-4 text-3xl text-white">
            No projects found.
          </h2>
          <p className="mt-2 max-w-md text-sm text-white/60">
            Initialize your first project to configure SDK keys and start
            triaging exceptions.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="silver-button mt-6 inline-flex items-center gap-2 px-6 py-3.5 text-[11px] font-medium"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create Project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <Link
              key={project.id}
              href={`/dashboard/projects/${project.id}`}
              className="frosted-glass group flex flex-col justify-between p-6 transition-colors hover:border-white/25"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-white/45">
                    {project.organizationName}
                  </span>
                  <span className="border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--text-silver)]">
                    {project.status}
                  </span>
                </div>

                <h2 className="editorial-headline mt-4 flex items-center justify-between text-3xl text-white">
                  <span>{project.name}</span>
                  <ArrowUpRight
                    className="h-4 w-4 text-white/40 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white"
                    aria-hidden="true"
                  />
                </h2>

                {project.description ? (
                  <p className="mt-2 line-clamp-2 text-sm text-white/60">
                    {project.description}
                  </p>
                ) : null}
              </div>

              <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">
                <span>
                  {[project.framework, project.language]
                    .filter(Boolean)
                    .join(" // ") || "GENERIC"}
                </span>
                <span>
                  {project.issueCount} issues · {project.activeKeyCount} keys
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-project-title"
            className="frosted-glass w-full max-w-lg bg-[#080808] p-8"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--text-silver)]">
                  Provision
                </p>
                <h2
                  id="new-project-title"
                  className="editorial-headline mt-1 text-3xl text-white"
                >
                  New Project.
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center border border-[var(--border-subtle)] text-white/70 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-6 space-y-4" noValidate>
              {errorMessage ? (
                <div
                  role="alert"
                  className="border border-white/25 bg-white/[0.04] px-4 py-3 text-xs text-white"
                >
                  {errorMessage}
                </div>
              ) : null}

              {organizations.length > 1 ? (
                <div className="space-y-1.5">
                  <label
                    htmlFor="project-org"
                    className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                  >
                    Organization
                  </label>
                  <select
                    id="project-org"
                    value={organizationId}
                    onChange={(event) => setOrganizationId(event.target.value)}
                    className="w-full border border-[var(--border-subtle)] bg-[#080808] px-3.5 py-2.5 text-sm text-white focus:border-white/30 focus:outline-none"
                  >
                    {organizations.map((org) => (
                      <option key={org.organizationId} value={org.organizationId}>
                        {org.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label
                  htmlFor="project-name"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                >
                  Project Name
                </label>
                <input
                  id="project-name"
                  type="text"
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Checkout API"
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="project-framework"
                    className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                  >
                    Framework
                  </label>
                  <input
                    id="project-framework"
                    type="text"
                    required
                    value={framework}
                    onChange={(event) => setFramework(event.target.value)}
                    placeholder="Next.js"
                    className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="project-language"
                    className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                  >
                    Language
                  </label>
                  <input
                    id="project-language"
                    type="text"
                    required
                    value={language}
                    onChange={(event) => setLanguage(event.target.value)}
                    placeholder="TypeScript"
                    className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="project-repo"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                >
                  Repository URL (Optional)
                </label>
                <input
                  id="project-repo"
                  type="url"
                  value={repositoryUrl}
                  onChange={(event) => setRepositoryUrl(event.target.value)}
                  placeholder="https://github.com/org/repo"
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="project-description"
                  className="block font-mono text-[10px] uppercase tracking-[0.25em] text-[var(--text-silver)]"
                >
                  Description (Optional)
                </label>
                <textarea
                  id="project-description"
                  rows={2}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Core payment and order orchestration service."
                  className="w-full border border-[var(--border-subtle)] bg-white/[0.02] px-3.5 py-2.5 text-sm text-white placeholder:text-white/25 focus:border-white/30 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="border border-[var(--border-subtle)] px-5 py-3 font-mono text-[11px] uppercase tracking-[0.2em] text-white/70 hover:text-white active:scale-[0.98]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="silver-button inline-flex items-center gap-2 px-6 py-3 text-[11px] font-medium disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      <span>Creating</span>
                    </>
                  ) : (
                    <span>Create Project</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
