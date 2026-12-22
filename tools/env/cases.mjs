/* cases: the longer case studies on /work/<slug>/, and the words the homepage and link previews use for each project.
   tools/env/pages.mjs lifts titles, links, stacks and demos from terminal.html; this file adds what the terminal
   doesn't say, so the terminal's own wording never has to change. Plain HTML strings, in reading order.
   Every claim is traceable to the project's repository. No em dashes. A body item is a section { h, html }, or
   "versions", "demo", "shot", "diagram" (the release's own pieces), or a figure { fig }. */
const ul = (...x) => `<ul>${x.map((t) => `<li>${t}</li>`).join("")}</ul>`;
const p = (...x) => x.map((t) => `<p>${t}</p>`).join("");
const flow = (t) => `<p class="flow">${t}</p>`;

export const CASES = {
  oathx: {
    title: "OathX, device accountability for nonprofits",
    desc: "A React and PostgreSQL project that records who is responsible for each device and what needs fixing. Architecture, access controls, testing and limits.",
    ogAlt: "OathX, device accountability for small nonprofits, above its device list with fictional data.",
    code: "asset-security-dashboard",
    body: [
      { h: "The problem", html: p("A small nonprofit has laptops, tablets and shared devices. When updates, backups and protection are tracked separately, it is hard to see what needs follow-up or who should do it. OathX keeps those answers in one record: what the device is, who is responsible for it, what is known about its security controls, and what to do next.") },
      "versions",
      { h: "Architecture", html: p("The demo and the workspace are both React and TypeScript, built from the same rules with different storage behind them. The demo keeps fictional records in the visitor's browser and has no backend. The workspace uses Supabase Auth and PostgreSQL. GitHub Pages only ever serves the static demo.") },
      "shot",
      { h: "Decisions", html: ul(
        "<b>Rules, not scores.</b> The same record always produces the same findings, and each finding gives its reason and a next step.",
        "<b>Unknown is an answer.</b> A missing backup status is reported as unknown. A device counts as healthy only when nothing is missing, overdue or unknown.",
        "<b>The capstone stays put.</b> The original version still runs at its first address, so the capstone presentation's links and QR code keep working. A build check compares its files with recorded hashes.") },
      { fig: { src: "assets/work/oathx-findings.webp", w: 1600, h: 900, alt: "OathX Findings screen for fictional Avery Literacy: 44 findings, 23 recorded gaps and 21 to verify, with one expanded to show its recommended next step", cap: "Findings in the local workspace, with fictional data. Each one says what was recorded and what to do next." } },
      { h: "Security controls", html: ul(
        "Row-level security is enabled and forced on all 12 workspace tables, so one organization can't read another's records.",
        "Signed-in users can't write to those tables directly. Changes go through database functions that check the caller's role, and check it again after waiting for a lock.",
        "Workers can update only the devices and tasks assigned to them. Viewers get a reduced summary.",
        "A CSV import is all or nothing. Exports neutralize cells that a spreadsheet would run as formulas.",
        "The build pipeline has read-only access to the repository and pins its actions to exact commits.") },
      { h: "Testing", html: p("The published code has 128 unit tests. Each push to the main branch also runs linting, a production build, a bundle check, the capstone hash check and browser tests. The local v2.1 build passed 146 unit tests and 160 database assertions, which cover role permissions, organization boundaries, malformed imports and repeated requests.",
        "Testing before the v2 release found that a signed-in user could create work items without limit: 1,200 requests in a row were all accepted. I added limits inside the database. With small test limits, the same run allowed 4 and refused 1,196.") },
      { h: "Limits", html: p("OathX is an academic project that uses fictional data. It evaluates what people record. It does not scan devices or confirm that a control is working. The workspace runs locally and has not been security-reviewed for hosting real accounts.") },
      { h: "Takeaway", html: p("Access rules control who may act, not how often. All 1,200 requests came from a user who was allowed to make them, so the fix was a separate limit in the database, not a stricter role.") }
    ]
  },
  homelab: {
    title: "Raspberry Pi homelab, DNS with AdGuard and Unbound",
    desc: "A Raspberry Pi 5 set up for filtered, recursive DNS with DNSSEC validation, and Rack Panel, the status display built to check it.",
    ogAlt: "Raspberry Pi homelab, above the Rack Panel status display showing the DNS path and system readings.",
    path: "homelab", code: "homelab",
    shotCap: "A lookup answered by the homelab's DNS on 29 June 2026, during the two-node version. The server address is covered.",
    lede: "A single Raspberry Pi 5 set up for filtered, recursive DNS with DNSSEC validation, and Rack Panel, the display I built to show whether it is working. An earlier version ran DNS on two nodes with tested failover.",
    homeLede: "A Raspberry Pi 5 set up for filtered, recursive DNS with DNSSEC validation, and a status panel I built to check it. An earlier version ran on two nodes with tested failover.",
    demoLabel: "Explanatory animation of the earlier two-node version",
    lead: { fig: { src: "assets/work/rack-panel.webp", w: 1280, h: 400, alt: "Rack Panel on a 1280 by 400 display: all checks passing, processor, temperature, memory and network readings, and the DNS path from clients through AdGuard and Unbound to the root servers", cap: "Rack Panel on the Pi, 29 November 2026. The query count leaves out the panel's own test queries." } },
    body: [
      { h: "The problem", html: p("Most home networks send every DNS lookup to an outside resolver. This project runs that service locally instead. It filters requests, resolves names from the root servers down, rejects answers that fail DNSSEC checks, and includes a way to test each step.") },
      { h: "Architecture", html: flow("my device → AdGuard Home → Unbound → root, TLD and authoritative servers") + p("AdGuard Home filters requests and listens on the local network. Unbound does the recursive lookups and checks DNSSEC signatures. It listens only on the Pi itself, so the network reaches it only through the filter. I administer the Pi over SSH, and Tailscale reaches it from elsewhere with no router ports opened.") },
      { h: "Decisions", html: ul(
        "<b>From two nodes to one.</b> The rebuild is a single Pi on NVMe storage. There is no failover or configuration sync to maintain, and no redundancy either.",
        "<b>Finishing the resolver path.</b> The two-node version had Unbound installed, but its last documented setup still forwarded to a public resolver. The rebuild sends every upstream query to Unbound.",
        "<b>A small panel, not a stack.</b> The earlier version ran Prometheus, Grafana and Uptime Kuma. Rack Panel is one Python program and a few static files, fitted to a 1280 by 400 touchscreen.") },
      { h: "Security controls", html: ul(
        "Rack Panel listens only on the Pi's loopback address, checks the Host header and sends a strict content security policy.",
        "It runs as its own unprivileged user and can't read the DNS log or AdGuard's configuration. A separate short-lived job reads those and passes on totals only.",
        "Both run in a systemd sandbox with a read-only file system and capped memory.") },
      { h: "Testing", html: ul(
        "A fresh query sent through AdGuard raised Unbound's own query counter, which shows the forwarding is real.",
        "A correctly signed domain came back marked as authenticated. A deliberately broken one was refused.",
        "Rack Panel repeats those two DNSSEC checks every 15 seconds and shows a fault if either one changes. Its 11 automated tests cover history gaps, file handling and request checks.") },
      { h: "Limits", html: p("DNS is set per device, so this covers only devices that are pointed at it. With one Pi, those devices lose DNS when it is offline. As of 29 November 2026, automated backup was not set up, and the panel says so.") },
      { h: "Takeaway", html: p("A healthy service is not proof that anything uses it. The June 2026 notes record Unbound healthy on both nodes while AdGuard still sent queries to a public resolver. The rebuild was checked end to end, with a fresh query that had to reach Unbound.") },
      { h: "The earlier version, retired September 2026", html: p("Two Pis shared a floating address. keepalived checked DNS every two seconds and moved the address when DNS stopped answering, not only when a node died. I tested failover and failback by stopping the service on the primary.") },
      "demo", "shot"
    ]
  },
  aws: {
    title: "AWS lab, a private S3 site with Terraform",
    desc: "A static site served over HTTPS from a private S3 bucket, using CloudFront, Origin Access Control and a policy limited to one distribution.",
    ogAlt: "AWS infrastructure lab, above the bucket policy from its Terraform configuration.",
    code: "homelab/tree/main/terraform-aws-static-site",
    shotCap: "The lab's page, served through CloudFront before I tore it down. The covered line was the repository link.",
    body: [
      { h: "The problem", html: p("A static site in S3 is often published by making the bucket public. This lab does the opposite. The bucket blocks public access, the site still loads over HTTPS, and the whole setup can be deleted and rebuilt from code.") },
      { h: "Architecture", html: flow("visitor → HTTPS → CloudFront → Origin Access Control → private S3 bucket") + p("Terraform creates all of it: the bucket, the page, the distribution and the policy that connects them.") },
      { h: "Decisions and controls", html: ul(
        "<b>All four S3 public access blocks are on.</b> A later mistake in a policy or ACL can't expose the bucket by itself.",
        "<b>The policy names one distribution.</b> CloudFront may read objects only for this distribution. Without that condition, the policy would trust the CloudFront service as a whole.",
        "<b>Read only.</b> The policy grants <code>s3:GetObject</code> and nothing else. CloudFront accepts only GET and HEAD, and redirects HTTP to HTTPS.",
        "<b>A random suffix on the bucket name.</b> Bucket names are global, so this lets the lab be rebuilt without a clash.") },
      { h: "The bucket policy", html: `<pre><code>Sid       = "AllowCloudFrontRead"
Effect    = "Allow"
Principal = { Service = "cloudfront.amazonaws.com" }
Action    = "s3:GetObject"
Resource  = "\${aws_s3_bucket.site.arn}/*"
Condition = {
  StringEquals = {
    "AWS:SourceArn" = aws_cloudfront_distribution.site.arn
  }
}</code></pre>` + `<p class="src">From <code>main.tf</code></p>` },
      { h: "Testing", html: p("I reviewed the plan before applying it and checked the HTTPS response after deployment. The configuration still passes <code>terraform validate</code>. I tore the lab down after testing, so there is no live link.") },
      "shot",
      { h: "Limits", html: p("This is a learning lab with one page. It uses CloudFront's default certificate, not a custom domain. It has no access logging, no web application firewall and no shared Terraform state. A production site would normally need all three.") },
      { h: "Takeaway", html: p("Keeping a bucket private takes several settings that do different jobs. The access blocks stop public exposure, Origin Access Control signs CloudFront's requests, and the policy decides which distribution is allowed.") }
    ]
  },
  triage: {
    title: "Claude Intake Triage Assistant, tested on 15 cases",
    desc: "Turns free-text requests for help into rows that staff can review. Two prompts compared on 15 cases, with results and limits.",
    ogAlt: "Claude Intake Triage, above a table comparing two prompts on 15 test requests.",
    code: "claude-intake-triage",
    shotCap: "Output from the revised prompt's run. In the review column, 1 means flagged for a person.",
    body: [
      { h: "The problem", html: p("Small nonprofits and student-support offices receive requests for help as free text. One message can mention both food and a job. Sorting those by hand is slow, and urgent or mixed requests get missed. This tool gives staff a first pass, and it is designed for a person to read every request.") },
      { h: "Architecture", html: flow("Google Form → Google Sheet → Apps Script → Claude API → the same row, for staff") },
      { h: "Decisions", html: ul(
        "<b>More than one need.</b> The first prompt returned a single category, so it had no way to record a second need. The revised prompt returns a primary category and any others.",
        "<b>A fixed list.</b> The model is told to choose from 11 named categories, which keeps the sheet easy to filter.",
        "<b>Suggestions only.</b> The prompt rules out eligibility decisions, promises of service, and medical, legal or financial advice. Nothing is sent to the person who asked.") },
      { h: "Controls", html: ul(
        "The script sends Claude only the request text. The form's name, email and ZIP code fields stay in the sheet.",
        "The API key is stored in Apps Script's properties, not in the code.",
        "If the API call fails, the row says ERROR and is marked for human review.") },
      { h: "Testing", html: p("The project includes 15 sample requests with expected answers. Both prompts ran against all of them, using Claude Haiku 4.5.") + `<table><thead><tr><th scope="col">Result</th><th scope="col">First prompt</th><th scope="col">Revised</th></tr></thead><tbody><tr><th scope="row">Correct primary category</th><td>14 of 15</td><td>15 of 15</td></tr><tr><th scope="row">All needs captured, in requests with several</th><td>0 of 10</td><td>9 of 10</td></tr><tr><th scope="row">Flagged for human review</th><td>15 of 15</td><td>6 of 15</td></tr></tbody></table>` + p("The miss was a request from someone who felt unsafe at home. It was categorized as housing and flagged for a person, but it did not list every need I expected. I left that result in place.") },
      "shot",
      { h: "Limits", html: p("Fifteen sample cases are a check, not a measure of real accuracy. The prompt was revised and scored on the same cases, so the second result is not an independent test. I have not tested what happens when a request tries to instruct the model.") },
      { h: "Takeaway", html: p("The first prompt chose the right main category in 14 of 15 cases, but its output had room for only one need, so it never captured a full request with several. Adding a field for the others raised that from 0 to 9 of 10.") }
    ]
  },
  "trading-lab": {
    title: "trading-lab, nine strategies tested and rejected",
    desc: "Nine popular trading strategies tested against pass/fail rules written in advance. All nine were rejected before live trading.",
    ogAlt: "trading-lab, nine strategies tested and nine rejected, above a chart of returns falling as trading costs rise.",
    code: "trading-lab",
    shotCap: "The recorded result for experiment 9. One failed check is enough to reject it.",
    lede: "Do popular trading strategies actually have an edge? Nine experiments, from stock mean reversion to copying Congress, each with pass/fail rules committed to git before its results existed. All nine were rejected before live trading.",
    homeLede: "Do popular trading strategies actually have an edge? Nine experiments, each with pass/fail rules committed to git before its results existed. All nine were rejected before live trading.",
    body: [
      { h: "The problem", html: p("Plenty of trading strategies look profitable in a backtest. This project asks whether any popular ones still have an edge after costs, and whether one would be worth automating on an AI-agent brokerage account.") },
      { h: "Method", html: `<ol><li>Write the pass and fail rules.</li><li>Commit them to git.</li><li>Build the test and check it against itself.</li><li>Run it, and accept whatever the rules say.</li></ol>` + p("For all nine experiments, the rules were in git before the results existed. The commit history shows the order.") },
      { h: "Decisions and controls", html: ul(
        "<b>A test that tries to catch cheating.</b> The stock engine multiplies every price after a cutoff date by one million, then checks that no earlier decision changed. If future data had leaked in, it would.",
        "<b>No tuning after the fact.</b> A different moving average happened to beat holding Bitcoin. Switching to it afterwards would have defeated the point, so it stayed a footnote.",
        "<b>Real costs.</b> Each trading test charges for its trades, and several ideas that looked fine before costs failed after them.",
        "<b>No order access.</b> The project has no live trading code, and the AI tools I used never placed an order.") },
      { h: "Results", html: p("All nine were rejected, and no money was traded.") + ul(
        "Buying short-term dips returned 54% when each buy and each sell cost 0.05%, and lost 41% when each cost 0.25%.",
        "One prediction-market strategy won 92% of its trades and still lost money after fees.",
        "The closest was a published trend rule. It cut the worst drop from 47% to 15% and passed four of five checks, but failed at higher costs.") },
      { fig: { src: "assets/work/trading-drawdown.webp", w: 1440, h: 608, alt: "Chart of drops from the previous peak, 2008 to 2026. The trend rule's worst drop was 15 percent, against 47 percent for the same five funds held", cap: "Experiment 9, the closest to passing. It lost less in bad years, earned less than half of SPY's yearly return, and was still rejected." } },
      "shot",
      { h: "Limits", html: p("These are historical tests using free data. The first test's stock list was today's large companies, which flatters the result, and it failed anyway. One early run was invalid because of a parsing error. I deleted its output unread, fixed the parser and ran it again. This is research, not investment advice.") },
      { h: "Takeaway", html: p("Writing the pass and fail rules first is what makes a result believable. Guardrails need testing too. A later audit found that the list meant to block the brokerage's trading tools didn't match their real names. No order was ever placed through them, and I disconnected the connector.") }
    ]
  }
};
