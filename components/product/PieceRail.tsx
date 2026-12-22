import { StyleSheet, View } from 'react-native';

import { Col, GUTTER, Row, Words } from '@/components/grid/Grid';
import { ROW_GAP, SearchTile } from '@/components/SearchTile';
import type { Product } from '@/constants/catalog';

/**
 * Some pieces on the grid under a name: the name in the first column and five
 * pieces to a row beside it, or two to a row on a phone. Used for "you may
 * also like" on a product and for a shop's own pieces.
 *
 * The caller hands in pieces already resolved against the shops' live
 * answers, so a price here is a confirmed one.
 */
export function PieceRail({
  title,
  items,
  wide,
  savedIds,
  onOpen,
  onToggleSave,
}: {
  title: string;
  items: Product[];
  wide: boolean;
  savedIds?: ReadonlySet<string>;
  onOpen: (item: Product) => void;
  onToggleSave?: (item: Product) => void;
}) {
  if (items.length === 0) return null;
  const across = wide ? 5 : 2;
  const rows = Array.from({ length: Math.ceil(items.length / across) }, (_, i) => items.slice(i * across, (i + 1) * across));
  const tile = (item: Product) => <SearchTile item={item} saved={savedIds?.has(item.id)} onPress={() => onOpen(item)} onToggleSave={onToggleSave ? () => onToggleSave(item) : undefined} />;
  return (
    <View style={s.rows}>
      {!wide && (
        <Row style={s.phoneTitle}>
          <Col rule>
            <Words bold header={2}>
              {title}
            </Words>
          </Col>
        </Row>
      )}
      {rows.map((row, i) => (
        <Row key={row[0].id}>
          {wide && (
            <Col rule={i === 0}>
              {i === 0 && (
                <Words bold header={2}>
                  {title}
                </Words>
              )}
            </Col>
          )}
          {Array.from({ length: across }, (_, j) => (
            <Col key={row[j]?.id ?? j} rule={i === 0 && wide && !!row[j]}>
              {row[j] ? tile(row[j]) : null}
            </Col>
          ))}
        </Row>
      ))}
    </View>
  );
}

const s = StyleSheet.create({ rows: { gap: ROW_GAP }, phoneTitle: { marginBottom: -GUTTER } });
