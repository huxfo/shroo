import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Col, GUTTER, LINE, Row, sectionGap, Words } from '@/components/grid/Grid';
import { Display } from '@/components/ui/Display';
import { Brand, TextSize } from '@/constants/theme';
import { useIsWideWeb } from '@/hooks/useResponsive';

/**
 * The top of an inside page: its name in the first three columns, and beside
 * it, standing on the same line, a few words of introduction. Every page's
 * second half starts at the fourth column, so the eye learns where to look.
 */
export function PageHead({ title, intro, aside }: { title: string; intro?: string; aside?: ReactNode }) {
  const wide = useIsWideWeb();
  const words = (
    <>
      {!!intro && <Words>{intro}</Words>}
      {aside}
    </>
  );
  const name = (
    <Display size={TextSize.large} color={Brand.ink} header={1} leading={60 / 56}>
      {title}
    </Display>
  );
  return (
    <View style={wide ? s.headWide : s.head}>
      {wide ? (
        <Row>
          <Col span={3}>{name}</Col>
          <Col span={2} style={s.foot}>
            {words}
          </Col>
          <Col />
        </Row>
      ) : (
        <>
          <Row>
            <Col>{name}</Col>
          </Row>
          {(!!intro || !!aside) && (
            <Row style={s.under}>
              <Col>{words}</Col>
            </Row>
          )}
        </>
      )}
    </View>
  );
}

/**
 * A stretch of an inside page, hanging from its rule: the name on the left,
 * what it says from the fourth column, two columns wide because that's a
 * comfortable line to read. The rest is left white. `full` gives lists and
 * forms the last column as well; `lead` replaces the name with something
 * bigger (a numeral).
 */
export function Section({ title, lead, full = false, children }: { title?: string; lead?: ReactNode; full?: boolean; children: ReactNode }) {
  const wide = useIsWideWeb();
  const head = lead ?? (
    <Words bold header={2}>
      {title}
    </Words>
  );
  if (!wide) {
    return (
      <Row>
        <Col rule>
          {head}
          <View style={s.bodyPhone}>{children}</View>
        </Col>
      </Row>
    );
  }
  return (
    <Row>
      <Col span={3} rule>
        {head}
      </Col>
      <Col span={full ? 3 : 2} rule style={s.body}>
        {children}
      </Col>
      {!full && <Col />}
    </Row>
  );
}

/** Sections one under another. Close enough to read as one page, apart from whatever follows. */
export function Sections({ children, apart = false }: { children: ReactNode; /** A new subject: the page's full gap above. */ apart?: boolean }) {
  const wide = useIsWideWeb();
  return <View style={[wide ? s.sectionsWide : s.sections, apart && { marginTop: sectionGap(wide) }]}>{children}</View>;
}

const s = StyleSheet.create({
  head: { paddingTop: 30, paddingBottom: 40 },
  headWide: { paddingTop: 40, paddingBottom: 60 },
  // The words stand on the title's own line.
  foot: { justifyContent: 'flex-end', paddingBottom: 10 },
  under: { marginTop: 10 },
  sections: { gap: LINE * 2 },
  sectionsWide: { gap: LINE * 3 },
  body: { gap: LINE },
  bodyPhone: { gap: LINE, marginTop: GUTTER / 2 },
});
