import Link from "next/link";
import {
  ArrowDown, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarClock, Check,
  CheckCircle2, ChevronRight, CloudUpload, Database, Download, FileCheck2,
  FileSpreadsheet, FileText, FolderOpen, Gauge, Layers3, ListChecks, Mail,
  MessageCircle, MoveRight, Phone, Plus, Search, ShieldCheck, Sparkles, Users,
} from "lucide-react";
import LandingMotion from "@/components/LandingMotion";
import MarketingNav from "@/components/MarketingNav";
import styles from "./page.module.css";

const previewPolicies = [
  { name: "Aarav Mehta", detail: "Health · PP-2048", initials: "AM", due: "Due today", tone: "today", premium: "₹18,450" },
  { name: "Simran Kaur", detail: "Motor · PP-2091", initials: "SK", due: "In 5 days", tone: "soon", premium: "₹12,800" },
  { name: "Kabir Shah", detail: "Life · PP-2116", initials: "KS", due: "In 12 days", tone: "next", premium: "₹32,000" },
];

const chapters = [
  { id: "organize", short: "Organize", label: "A HOME FOR EVERY RECORD", title: <>Different files.<br /><em>One connected workspace.</em></>, copy: "Your insurers may use different spreadsheets. Your day doesn't have to revolve around them. Bring the records together, review the details, and keep the original source within reach.", benefits: ["Excel, XLS & CSV · multiple files and sheets", "Reviewable column mapping & duplicate matching"], icon: CloudUpload },
  { id: "prioritize", short: "Prioritize", label: "A CLEARER NEXT CONVERSATION", title: <>Know what's due.<br /><em>Know what to do.</em></>, copy: "Give every follow-up a little more context. See upcoming and overdue renewals, find the customer behind the policy, and carry the conversation forward with notes and clear outcomes.", benefits: ["Call, email & WhatsApp contact actions", "Five follow-up states, from first contact to closure"], icon: CalendarClock },
  { id: "understand", short: "Understand", label: "THE BIG PICTURE, WITHOUT THE GUESSWORK", title: <>Your portfolio.<br /><em>A clearer perspective.</em></>, copy: "Step back from individual rows. Explore renewal exposure, premium distribution, and data quality through two distinct analytics views—all built around the records in your workspace.", benefits: ["Operational analytics & business insights", "Portfolio, renewal & data-quality perspectives"], icon: Gauge },
];

const dayMoments = [
  { time: "08:45", short: "Open", icon: FolderOpen, title: "The workspace opens.", copy: "Today's renewals, upcoming calls, and every policy record waiting in one calm view.", note: "Your daily overview" },
  { time: "10:10", short: "Renewals", icon: CalendarClock, title: "The next renewal, ready.", copy: "Upcoming and overdue policies move to the front, with the customer behind each one.", note: "Renewal queue" },
  { time: "11:30", short: "Follow up", icon: Phone, title: "A call with context.", copy: "Call, email, or message from the record. Keep the note with the policy you discussed.", note: "Customer record" },
  { time: "14:00", short: "Records", icon: Search, title: "Any record, found fast.", copy: "Search by customer, policy number, or insurer — and follow the trail to the source.", note: "Searchable records" },
  { time: "17:30", short: "Close", icon: Download, title: "The day, wrapped up.", copy: "Export a filtered list, download Excel, or keep a full JSON backup when you need it.", note: "Export & backup" },
];

const questions = [
  { question: "Can I keep using my existing spreadsheets?", answer: "Yes. PolicyPulse accepts Excel (.xlsx and .xls) and CSV files, including multiple files and worksheets. Suggested column mapping helps you get started, and you can review or adjust the columns before importing. You can also add policies manually." },
  { question: "What happens when I import an updated file?", answer: "Records are matched using policy number and insurer. You can review how matching policies are handled, update existing records, or skip duplicates. Original file, sheet, and row details stay connected to imported records." },
  { question: "Does PolicyPulse send messages automatically?", answer: "No. Contact actions open your phone, email, or WhatsApp workflow so you stay in control of the conversation. You can keep follow-up notes and mark a policy as To Contact, Contacted, Interested, Renewed, or Lost. Scheduled reminder delivery is not currently included." },
  { question: "How are the two analytics views different?", answer: "Analytics focuses on policy operations: upcoming renewals, expiry trends, follow-up status, and data quality. Business Analytics gives you a portfolio-level view of premium, renewal exposure, insurer concentration, and customer value. Both use your existing policy records." },
  { question: "Can I export or back up my workspace?", answer: "Yes. Download policy records to Excel, export a filtered list or renewal queue, or create a full JSON workspace backup from Settings. A previously generated backup can be restored after you review and confirm the replacement." },
];

function WorkspacePreview() {
  return (
    <figure className={styles.workspacePreview} aria-label="Illustrative PolicyPulse renewal workspace">
      <figcaption className={styles.previewCaption}><span className={styles.previewDot} /> A LITTLE CLARITY, AT A GLANCE <span>Illustrative data</span></figcaption>
      <div className={styles.dashboardCard}>
        <div className={styles.previewSidebar} aria-hidden="true">
          <ShieldCheck size={24} />
          <span><FolderOpen size={18} /></span>
          <span className={styles.previewActive}><CalendarClock size={18} /></span>
          <span><Users size={18} /></span>
          <span><Gauge size={18} /></span>
          <span className={styles.sidebarBottom}><Layers3 size={18} /></span>
        </div>
        <div className={styles.previewMain}>
          <div className={styles.cardTop}><div><small>YOUR DAILY OVERVIEW</small><h3>Your renewals, in focus.</h3><p>A good day starts with a clear next step.</p></div><span className={styles.previewAvatar}>PP</span></div>
          <div className={styles.metricGrid}>
            <div><span>Policy records <FolderOpen size={14} /></span><strong>248</strong><small>One connected portfolio</small></div>
            <div><span>Due in 30 days <CalendarClock size={14} /></span><strong>18</strong><small>Ready for your next action</small></div>
          </div>
          <div className={styles.previewSectionTitle}><h4>Priority renewals</h4><span>Next 14 days <ChevronRight size={11} /></span></div>
          <div className={styles.previewRows}>
            {previewPolicies.map((policy) => (
              <div className={styles.policyRow} key={policy.name}>
                <span className={styles.companyIcon}>{policy.initials}</span>
                <span className={styles.policyName}>{policy.name}<small>{policy.detail}</small></span>
                <span className={`${styles.dueBadge} ${styles[policy.tone]}`}><span />{policy.due}</span>
                <b>{policy.premium}</b><ChevronRight size={14} aria-hidden="true" />
              </div>
            ))}
          </div>
          <div className={styles.previewFoot}><CheckCircle2 size={14} /><span>Policy details and source records, always connected.</span></div>
        </div>
      </div>
    </figure>
  );
}

function ImportPreview() {
  return (
    <figure className={`${styles.chapterPreview} ${styles.importPreview}`}>
      <figcaption><span><CloudUpload size={17} /> Bring your records together</span><small>Illustrative preview</small></figcaption>
      <div className={styles.importFiles}>
        {[["motor_policies.xlsx", "128 records", "XLSX"], ["health_november.xlsx", "76 records", "XLSX"], ["life_portfolio.csv", "44 records", "CSV"]].map(([name, count, type]) => (
          <div className={styles.importFile} key={name}><span className={styles.fileIcon}><FileSpreadsheet size={19} /></span><div><b>{name}</b><small>{count} · Ready to review</small></div><span className={styles.fileType}>{type}</span><CheckCircle2 size={16} /></div>
        ))}
      </div>
      <div className={styles.mappingLabel}><span>YOUR COLUMN</span><MoveRight size={14} /><span>WORKSPACE FIELD</span></div>
      <div className={styles.mappingRow}><span>Policy No.</span><ArrowRight size={14} /><b>Policy number</b></div>
      <div className={styles.mappingRow}><span>Renewal Date</span><ArrowRight size={14} /><b>Expiry date</b></div>
      <div className={styles.importSummary}><Layers3 size={16} /><span><b>3 files. 248 records.</b> One place to begin.</span></div>
    </figure>
  );
}

function RenewalPreview() {
  return (
    <figure className={`${styles.chapterPreview} ${styles.renewalPreview}`}>
      <figcaption><span><CalendarClock size={17} /> Your next conversation</span><small>Illustrative preview</small></figcaption>
      <div className={styles.renewalCustomer}><span className={styles.customerAvatar}>AM</span><div><h4>Aarav Mehta</h4><p>Health insurance · PP-2048</p></div><span className={`${styles.dueBadge} ${styles.today}`}>Due today</span></div>
      <div className={styles.renewalDetails}><span>Annual premium<strong>₹18,450</strong></span><span>Follow-up status<strong><span className={styles.statusDot} /> Contacted</strong></span></div>
      <div className={styles.contactChips} aria-label="Available customer contact methods"><span><Phone size={14} /> Call</span><span><Mail size={14} /> Email</span><span><MessageCircle size={14} /> WhatsApp</span></div>
      <div className={styles.notePreview}><span><FileText size={14} /> A NOTE FOR THE NEXT CALL</span><p>Discuss the family cover options.<br />Call back after 3 PM.</p><small><Check size={12} /> Follow-up context, kept with the policy.</small></div>
      <div className={styles.renewalFoot}><span>From first contact to a clear outcome.</span><ArrowUpRight size={16} /></div>
    </figure>
  );
}

function InsightsPreview() {
  return (
    <figure className={`${styles.chapterPreview} ${styles.insightsPreview}`}>
      <figcaption><span><Gauge size={17} /> A portfolio perspective</span><small>Illustrative data</small></figcaption>
      <div className={styles.insightMetrics}><div><span>Portfolio premium</span><strong>₹6.8L</strong><small>Across your policy records</small></div><div><span>Upcoming renewals</span><strong>18</strong><small>In the next 30 days</small></div></div>
      <div className={styles.insightHeading}><h4>Two views. One portfolio.</h4><Layers3 size={16} /></div>
      <div className={styles.insightRow}><span className={styles.insightIcon}><ListChecks size={17} /></span><div><b>Operational clarity</b><span>Renewals, follow-ups & data quality</span></div><Check size={15} /></div>
      <div className={styles.insightRow}><span className={styles.insightIcon}><Gauge size={17} /></span><div><b>Business perspective</b><span>Premium, exposure & concentration</span></div><Check size={15} /></div>
      <div className={styles.insightNote}><Sparkles size={16} /><p>More context for your decisions.<br /><b>Built from the records you already have.</b></p></div>
    </figure>
  );
}

export default function HomePage() {
  return (
    <LandingMotion className={styles.site}>
      <a href="#landing-content" className={`skip-link ${styles.landingSkip}`}>Skip to content</a>
      <div className={styles.readingProgress} aria-hidden="true"><span data-reading-progress /></div>
      <MarketingNav />
      <main id="landing-content" tabIndex={-1} className={styles.landingMain}>
        <section className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroBackdrop} aria-hidden="true"><span data-parallax="0.16" /><span data-parallax="0.1" /><span data-parallax="0.05" /></div>
          <div className={styles.heroCopy}>
            <div className={styles.eyebrow} data-enter="1"><span className={styles.liveDot} /> A CLEARER DAY AT WORK</div>
            <h1 id="hero-title" data-enter="2"><span className={styles.heroLead}>Less spreadsheet work.</span><em>More meaningful<br />conversations.</em></h1>
            <p className={styles.heroDescription} data-enter="3">You look after the relationships.<br /><strong>Let your workspace connect the details.</strong> Bring policies together, stay ahead of renewals, and make room for the work that matters.</p>
            <div className={styles.heroActions} data-enter="4"><Link href="/signup" className={styles.primaryButton}>Create your workspace <ArrowUpRight size={19} /></Link><a href="#how-it-works" className={styles.textButton}><span className={styles.playIcon}><ArrowDownRight size={17} /></span>See how it works</a></div>
            <div className={styles.trustLine} data-enter="5"><CheckCircle2 size={15} /><span>Your existing Excel & CSV files. A fresh perspective.</span></div>
          </div>
          <div className={styles.heroVisual} data-hero-visual data-enter="3">
            <div className={styles.visualOrbit} aria-hidden="true" data-parallax="0.08"><span /><span /><span /><i /></div>
            <div className={styles.previewTilt} data-tilt><WorkspacePreview /></div>
            <div className={styles.floatingSource}><span><FileCheck2 size={20} /></span><div><b>The source, always in sight.</b><small>health_november.xlsx · row 24</small></div><Check size={16} /></div>
            <div className={styles.visualSignature}><span /><p>A little less scattered.<br /><em>A lot more connected.</em></p><ArrowDownRight size={29} /></div>
          </div>
          <a href="#platform" className={styles.scrollPrompt} aria-label="Scroll to explore the platform"><span>TAKE A CLOSER LOOK</span><ArrowDown size={15} /></a>
        </section>

        <section className={styles.toolsStrip} aria-label="Your everyday tools, connected"><span>BUILT AROUND<br /><b>THE WAY YOU WORK</b></span><div><span><FileSpreadsheet size={20} /> Excel & CSV</span><i /><span><Search size={20} /> Searchable records</span><i /><span><ListChecks size={20} /> Renewal follow-ups</span><i /><span><ShieldCheck size={20} /> Your own workspace</span></div></section>

        <section className={styles.story} id="platform" data-story aria-labelledby="platform-title">
          <div className={styles.storyStage} data-story-stage>
            <div className={styles.storyHeader} data-reveal>
              <div><span className={styles.eyebrow}>ONE WORKSPACE. A BETTER WORKFLOW.</span><h2 id="platform-title">From the first file to<br /><em>the next conversation.</em></h2></div>
              <p>The details belong together.<br />So does the work you do with them.</p>
            </div>
            <div className={styles.storyViewport} data-story-viewport>
              <div className={styles.storyTrack} data-story-track>
                {chapters.map(({ id, label, title, copy, benefits, icon: Icon }, index) => (
                  <article className={`${styles.storyPanel} ${styles[id]}`} id={`platform-chapter-${index + 1}`} data-story-panel key={id} aria-labelledby={`chapter-title-${index + 1}`}>
                    <div className={styles.chapterCopy}><div className={styles.chapterLabel}><span>0{index + 1}</span><Icon size={16} /><b>{label}</b></div><h3 id={`chapter-title-${index + 1}`}>{title}</h3><p>{copy}</p><ul>{benefits.map((benefit) => <li key={benefit}><CheckCircle2 size={15} />{benefit}</li>)}</ul></div>
                    <div className={styles.storyVisual}>{index === 0 ? <ImportPreview /> : index === 1 ? <RenewalPreview /> : <InsightsPreview />}</div>
                  </article>
                ))}
              </div>
            </div>
            <div className={styles.storyFooter}>
              <div className={styles.chapterNavigation} data-story-nav role="group" aria-label="Explore platform chapters">{chapters.map(({ short }, index) => <button type="button" key={short} data-story-jump={index} aria-controls={`platform-chapter-${index + 1}`} aria-label={`Explore chapter ${index + 1}: ${short}`}><span>0{index + 1}</span>{short}</button>)}</div>
              <span className={styles.storyFallbackLabel}>ORGANIZE <MoveRight size={17} /> PRIORITIZE <MoveRight size={17} /> UNDERSTAND</span>
              <div className={styles.storyPosition}><span data-story-count>01 / 03</span><span className={styles.storyProgress} aria-hidden="true"><i data-story-progress /></span><span>Scroll to explore <MoveRight size={15} /></span></div>
              <a href="#capabilities" className={styles.storySkip}>Beyond the overview <ArrowDownRight size={16} /></a>
            </div>
          </div>
        </section>

        <section className={styles.dayline} data-dayline aria-labelledby="dayline-title">
          <div className={styles.daylineStage} data-dayline-stage>
            <div className={styles.daylineHeader} data-reveal>
              <div>
                <span className={styles.eyebrow}>A DAY, IN CLEARER VIEW</span>
                <h2 id="dayline-title">Small steps.<br /><em>One connected day.</em></h2>
              </div>
              <p>Illustrative moments from a PolicyPulse workday.<br />Scroll sideways through the hours.</p>
            </div>
            <div className={styles.daylineViewport} data-dayline-viewport>
              <div className={styles.daylineTrack} data-dayline-track>
                {dayMoments.map(({ time, short, title, copy, note, icon: Icon }, index) => (
                  <article className={styles.daylineCard} id={`dayline-card-${index + 1}`} data-dayline-card key={short} aria-label={`${time} · ${title}`}>
                    <div className={styles.daylineTime}><span>0{index + 1}</span>{time}</div>
                    <span className={styles.daylineIcon}><Icon size={20} /></span>
                    <h3>{title}</h3>
                    <p>{copy}</p>
                    <small><CheckCircle2 size={13} />{note}</small>
                  </article>
                ))}
              </div>
            </div>
            <div className={styles.daylineFooter}>
              <div className={styles.daylineControls} data-dayline-nav role="group" aria-label="Explore the workday moments">{dayMoments.map(({ short }, index) => <button type="button" key={short} data-dayline-jump={index} aria-controls={`dayline-card-${index + 1}`} aria-label={`Show moment ${index + 1}: ${short}`}><span>0{index + 1}</span>{short}</button>)}</div>
              <span className={styles.daylineFallbackLabel}>SCROLL SIDEWAYS <MoveRight size={16} /></span>
              <span className={styles.daylinePosition}><span data-dayline-count>01 / 05</span><i className={styles.daylineProgress}><i data-dayline-progress /></i></span>
            </div>
          </div>
        </section>

        <section className={styles.capabilities} id="capabilities" aria-labelledby="capabilities-title">
          <div className={styles.sectionHeading} data-reveal><div><span className={styles.eyebrow}>THOUGHTFUL DETAILS. EVERYDAY DIFFERENCE.</span><h2 id="capabilities-title">Everything you need.<br /><em>Nothing in your way.</em></h2></div><p>Find the record. Remember the conversation. Keep the source. A calmer home for the small details that make a big difference.</p></div>
          <div className={styles.capabilityGrid}>
            <article className={`${styles.capabilityCard} ${styles.recordsCard}`} data-reveal>
              <div className={styles.capabilityIcon}><Search size={23} /></div><h3>The right record.<br /><em>Right when you need it.</em></h3><p>Search by customer, policy, insurer, or contact details. Filter your portfolio and add or edit a policy without starting another spreadsheet.</p>
              <div className={styles.recordIllustration}><div className={styles.searchPreview}><Search size={15} /><span>Aarav Mehta</span><small>1 matching record</small></div><div className={styles.recordPreviewRow}><span className={styles.companyIcon}>AM</span><span><b>Aarav Mehta</b><small>Health insurance · PP-2048</small></span><span className={`${styles.dueBadge} ${styles.today}`}>Due today</span><ArrowUpRight size={16} /></div><small>Illustrative record view</small></div>
            </article>
            <article className={`${styles.capabilityCard} ${styles.customerCard}`} data-reveal>
              <div className={styles.capabilityIcon}><Users size={23} /></div><h3>More context.<br /><em>Better conversations.</em></h3><p>Keep customer details, policy notes, and follow-up outcomes connected. Pick up where your last conversation left off.</p>
              <div className={styles.customerIllustration}><span className={styles.largeCustomerAvatar}>AM</span><b>Aarav Mehta</b><span>Customer & policy details, together.</span><div className={styles.customerContactIcons} aria-label="Call, email, and WhatsApp contact actions"><span><Phone size={17} /></span><span><Mail size={17} /></span><span><MessageCircle size={17} /></span></div><div className={styles.customerNote}><FileText size={15} /><p>"Discuss family cover options.<br />Call back after 3 PM."</p></div><div className={styles.followUpStates}><span>To Contact</span><span className={styles.highlightedState}><Check size={12} /> Contacted</span><span>Interested</span><span>Renewed</span><span>Lost</span></div><small>Illustrative customer view</small></div>
            </article>
            <article className={`${styles.capabilityCard} ${styles.sourceCard}`} data-reveal><div className={styles.capabilityIcon}><Layers3 size={23} /></div><h3>A trail back<br /><em>to the original.</em></h3><p>Keep file, sheet, and row details with every imported policy. The source is never a guessing game.</p><div className={styles.sourceIllustration}><FileSpreadsheet size={20} /><div><b>health_november.xlsx</b><span>Policies sheet <i /> Row 24</span></div><CheckCircle2 size={16} /></div></article>
            <article className={`${styles.capabilityCard} ${styles.exportCard}`} data-reveal><div className={styles.capabilityIcon}><Download size={23} /></div><h3>Your records.<br /><em>Your next move.</em></h3><p>Export policy records to Excel. Keep a full JSON backup, ready to restore when you need it.</p><div className={styles.exportIllustration}><span><FileSpreadsheet size={18} /><b>Excel export</b><small>.xlsx</small></span><span><Database size={18} /><b>Workspace backup</b><small>.json</small></span></div></article>
          </div>
        </section>

        <section className={styles.workflow} id="how-it-works" aria-labelledby="workflow-title">
          <div className={styles.workflowIntro} data-reveal><span className={styles.eyebrow}>A SIMPLE START. A BETTER EVERYDAY.</span><h2 id="workflow-title">Bring what you have.<br /><em>Build a clearer day.</em></h2><p>No new spreadsheet ritual. No complicated starting point.<br />Just your records, with a little more room to work.</p></div>
          <ol className={styles.steps}>
            {[
              ["Make it your workspace.", "Create an account and add your agent or agency details. A personal home for your policies—and your way of working."],
              ["Bring the details together.", "Upload your Excel or CSV files, review the suggested columns, and import. Prefer to start small? Add a policy manually."],
              ["Take the next right action.", "Find a customer. Follow up on a renewal. Explore your portfolio. Export or back up whenever you need to."],
            ].map(([title, copy], index) => <li className={styles.step} key={title} data-reveal><span className={styles.stepNumber}>0{index + 1}</span><h3>{title}</h3><p>{copy}</p></li>)}
          </ol>
          <div className={styles.workflowAction} data-reveal><Link href="/signup" className={styles.primaryButton}>Let's bring it together <ArrowUpRight size={18} /></Link><span>Start with the information you already have.</span></div>
        </section>

        <section className={styles.security} id="security" aria-labelledby="security-title" data-reveal>
          <div className={styles.securityArt} aria-hidden="true"><div className={styles.shieldOrbit} data-parallax="0.1"><span /><span /><span /><div><ShieldCheck size={66} strokeWidth={1.15} /></div><i><FileSpreadsheet size={21} /></i><i><Database size={21} /></i></div><p>Connected.<br /><em>Not locked away.</em></p></div>
          <div className={styles.securityCopy}><span className={styles.eyebrow}>YOUR RECORDS. YOUR CONTROL.</span><h2 id="security-title">A workspace that keeps<br /><em>you in the picture.</em></h2><p>Your files are parsed in your browser. Imported records are saved to your account's configured Supabase workspace. And when you need to take the information with you, you can.</p><ul><li><FileSpreadsheet size={17} /> Source files read in your browser</li><li><Database size={17} /> Imported records saved to your configured workspace</li><li><Download size={17} /> Excel exports & full workspace backups</li></ul><div className={styles.privacyNote}><ShieldCheck size={17} /><small>Workspace privacy depends on correctly configured authentication and database access policies. PolicyPulse does not certify regulatory compliance.</small></div></div>
        </section>

        <section className={styles.faq} aria-labelledby="faq-title">
          <div className={styles.faqIntro} data-reveal><span className={styles.eyebrow}>A FEW THINGS WORTH KNOWING</span><h2 id="faq-title">Good questions.<br /><em>Clear answers.</em></h2><p>A closer look at how PolicyPulse fits into your everyday work.</p><a href="#how-it-works" className={styles.textButton}>Back to the simple start <ArrowUpRight size={17} /></a></div>
          <div className={styles.faqList} data-reveal>{questions.map(({ question, answer }) => <details className={styles.faqItem} key={question}><summary>{question}<Plus size={19} aria-hidden="true" /></summary><p>{answer}</p></details>)}</div>
        </section>

        <section className={styles.finalCta} aria-labelledby="final-title">
          <div className={styles.ctaOrbit} aria-hidden="true" data-parallax="0.12"><span /><span /><span /></div>
          <div data-reveal><span className={styles.eyebrow}><span className={styles.liveDot} /> YOUR NEXT WORKDAY, IN FOCUS</span><h2 id="final-title">A clearer picture.<br /><em>A more focused day.</em></h2><p>Your policies. Your customers. Your next move.<br />Bring them together with PolicyPulse.</p><Link href="/signup" className={styles.primaryButton}>Create your workspace <ArrowUpRight size={19} /></Link><span className={styles.finalLogin}>Already have an account? <Link href="/login">Log in <ArrowUpRight size={14} /></Link></span></div>
        </section>
      </main>
      <footer className={styles.footer}><Link href="/" aria-label="PolicyPulse home"><img src="/policypulse-logo.png" alt="PolicyPulse" width="174" height="58" /></Link><span>A little less scattered. A lot more connected.</span><span>© {new Date().getFullYear()} PolicyPulse</span></footer>
      <div className={styles.pointerHalo} data-pointer-halo aria-hidden="true" />
    </LandingMotion>
  );
}
