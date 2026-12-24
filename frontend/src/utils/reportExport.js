function fenceCode(code) {
  const text = String(code ?? "");
  const tick = String.fromCharCode(96);
  const runs = text.match(/`+/g) || [];
  const fence = tick.repeat(Math.max(3, ...runs.map((run) => run.length + 1)));
  return [fence, text, fence].join("\n");
}

export function reportMarkdown(review, repository = null) {
  const lines = [
    "# CodeSense Review Report", "",
    `- Review ID: ${review.reviewId}`,
    `- Status: ${review.status}`,
    `- Language: ${review.language}`,
    `- Created: ${review.createdAt}`,
  ];
  if (repository?.fullName) lines.push(`- Repository: ${repository.fullName}`);
  lines.push("", "## Summary", "", review.summary || "No summary provided.", "", "## Findings", "");
  const issues = review.issues || [];
  if (!issues.length) lines.push("No findings recorded.", "");
  for (const issue of issues) {
    lines.push(`### ${issue.severity} · ${issue.type}`, "");
    if (issue.filePath) lines.push(`File: ${issue.filePath}`);
    if (issue.line != null) lines.push(`Line: ${issue.line}`);
    lines.push("", issue.description || "", "");
    if (issue.suggestion) lines.push("Suggested fix", "", issue.suggestion, "");
  }
  lines.push("## Complexity", "");
  const complexity = review.complexity || [];
  if (!complexity.length) lines.push("No metrics recorded.", "");
  for (const item of complexity) {
    lines.push(`- ${item.filePath || "Submitted code"} · ${item.linesOfCode} lines · score ${item.cyclomaticComplexity} · ${item.level}`);
  }
  lines.push("", "## Suggested tests", "");
  const tests = review.testCases || [];
  if (!tests.length) lines.push("No test suggestions recorded.", "");
  for (const test of tests) {
    lines.push(`### ${test.framework || "Test"}`, "");
    if (test.filePath) lines.push(`File: ${test.filePath}`, "");
    lines.push(test.purpose || "", "", fenceCode(test.code), "");
  }
  return lines.join("\n");
}

export function downloadReport(review, repository) {
  const blob = new Blob([reportMarkdown(review, repository)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `codesense-review-${String(review.reviewId).replace(/[^a-zA-Z0-9-]/g, "_")}.md`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
