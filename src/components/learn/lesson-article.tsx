import { ArrowRight, ArrowUpRight } from "lucide-react";
import type { JSX } from "react";

import { BillJourney } from "@/components/bills/bill-journey";
import { PageHeader } from "@/components/layout/page-header";
import { GlossaryProse } from "@/components/learn/glossary-prose";
import { LessonSources } from "@/components/learn/lesson-sources";
import { CalloutCard } from "@/components/ui/callout-card";
import { DetailPanel } from "@/components/ui/detail-panel";
import { type Lesson, type LessonStep, lessonNumber } from "@/lib/learn/lessons";

/** Props for {@link LessonArticle}. */
type LessonArticleProps = {
  /** The module to render. */
  lesson: Lesson;
};

/**
 * The body of one learning module: header, numbered steps, an honest-limits panel, the citation list, and a "read this
 * next" callout. The content lives in `src/lib/learn/lessons.ts`, so adding a module is a data edit, not a new page.
 *
 * The limits panel is mandatory and accented: every lesson is a simplification, and this is where it says which one. A
 * reader skimming the steps still passes it on the way to the sources.
 *
 * Steps and limits run through {@link GlossaryProse}, since these lessons are read *because* the vocabulary is
 * unfamiliar. Headings and intro don't: a dotted underline in display type reads as damage, and the step repeats the
 * term anyway.
 *
 * @param props - {@link LessonArticleProps}.
 * @returns The full lesson body, ready to drop inside a `SiteShell`.
 */
export function LessonArticle({ lesson }: LessonArticleProps): JSX.Element {
  const stepCount: number = lesson.steps.length;

  return (
    <>
      <PageHeader
        eyebrow={`Civic Basics · Lesson ${lessonNumber(lesson)}`}
        title={lesson.heading}
        description={lesson.intro}
      />

      <div className="lesson-steps">
        {lesson.steps.map(
          (step: LessonStep, index: number): JSX.Element => (
            <DetailPanel
              as="article"
              className="lesson-step"
              heading={step.heading}
              headingId={`lesson-${step.id}`}
              key={step.id}
              kicker={`${lesson.stepNoun} ${index + 1} of ${stepCount}`}
            >
              <p className="muted-copy">
                <GlossaryProse text={step.copy} />
              </p>
              {step.stage ? <BillJourney stage={step.stage} compact /> : null}
            </DetailPanel>
          ),
        )}
      </div>

      <DetailPanel
        accent
        className="lesson-limits"
        heading={lesson.limitsHeading}
        headingId="lesson-limits-heading"
        kicker="Stated Plainly"
      >
        <ul>
          {lesson.limits.map(
            (limit: string): JSX.Element => (
              <li key={limit}>
                <GlossaryProse text={limit} />
              </li>
            ),
          )}
        </ul>
      </DetailPanel>

      <LessonSources sources={lesson.sources} headingId="lesson-sources-heading" />

      <CalloutCard
        body={lesson.next.body}
        heading={lesson.next.heading}
        headingId="lesson-next-heading"
        href={lesson.next.href}
        icon={ArrowUpRight}
        kicker={lesson.next.kicker}
        linkIcon={ArrowRight}
        linkLabel={lesson.next.linkLabel}
      />
    </>
  );
}
