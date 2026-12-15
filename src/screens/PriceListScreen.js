import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import AppHeader from '../components/AppHeader';
import UiIcon from '../components/UiIcon';
import { authService } from '../services/authService';
import { colors, spacing } from '../theme';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';

const categoryColors = ['#2D3980', '#E57A44', '#4E9C76', '#C28A2C', '#5689B6', '#A86692'];

function firstValue(item, keys, fallback = '') {
  for (const key of keys) if (item?.[key] !== undefined && item?.[key] !== null && item[key] !== '') return item[key];
  return fallback;
}

function normalizePriceList(payload) {
  const source = payload?.data || payload || {};
  const rawCategories = source.categories || source.product_categories || source.category_list || [];
  const categoryRows = Array.isArray(rawCategories) ? rawCategories : Object.values(rawCategories || {});
  const categories = [{ id: 'all', label: 'All products', count: 0, color: categoryColors[0] }];
  const products = [];
  categoryRows.forEach((categoryRow, categoryIndex) => {
    const categoryId = String(firstValue(categoryRow, ['category_id', 'id', 'code'], categoryIndex));
    const categoryProducts = firstValue(categoryRow, ['products', 'items'], []);
    const productRows = Array.isArray(categoryProducts) ? categoryProducts : Object.values(categoryProducts || {});
    categories.push({ id: categoryId, label: String(firstValue(categoryRow, ['name', 'category_name', 'label'], 'Uncategorised')), count: productRows.length, color: categoryColors[(categoryIndex + 1) % categoryColors.length] });
    productRows.forEach((item, productIndex) => products.push({
      id: String(firstValue(item, ['product_id', 'id', 'code'], `${categoryId}-${productIndex}`)),
      category: categoryId,
      name: String(firstValue(item, ['name', 'product_name', 'title'], 'Unnamed product')),
      pack: String(firstValue(item, ['pack_size', 'packing', 'pack', 'unit'], '')),
      price: String(firstValue(item, ['rate', 'price', 'trade_price', 'mrp'], '—')),
      code: String(firstValue(item, ['short_code', 'code', 'sku'], '')),
    }));
  });
  categories[0].count = products.length;
  return { categories, products, updatedAt: firstValue(source, ['effective_date', 'updated_at', 'last_updated', 'updatedAt'], 'Live price list') };
}

function productForm(name) {
  const value = String(name || '').toLowerCase();
  if (/(injection|inj\\b|vial|ampoule|ampule)/.test(value)) return 'injection';
  if (/(syrup|suspension|oral liquid|solution)/.test(value)) return 'syrup';
  if (/(ointment|cream|gel|lotion|oil)/.test(value)) return 'ointment';
  if (/(capsule|cap\\b)/.test(value)) return 'capsule';
  return 'tablet';
}

function CategoryItem({ category, active, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.categoryItem, active && styles.categoryItemActive]}><View style={[styles.categoryDot, { backgroundColor: category.color }]} /><Text style={[styles.categoryLabel, active && styles.categoryLabelActive]} numberOfLines={1}>{category.label}</Text><Text style={[styles.categoryCount, active && styles.categoryCountActive]}>{category.count}</Text></Pressable>;
}

export default function PriceListScreen() {
  const { isTablet, isLandscape } = useResponsiveLayout();
  const [data, setData] = useState({ categories: [], products: [], updatedAt: '' });
  const [activeCategory, setActiveCategory] = useState('all');
  const [query, setQueryState] = useState('');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [page, setPage] = useState(0);

  useEffect(() => {
    let active = true;
    authService.getPriceList().then((payload) => { if (!active) return; setData(normalizePriceList(payload)); setStatus('ready'); }).catch((requestError) => { if (!active) return; setError(requestError.message || 'Unable to load the live price list.'); setStatus('error'); });
    return () => { active = false; };
  }, []);

  const filteredProducts = useMemo(() => data.products.filter((product) => (activeCategory === 'all' || product.category === activeCategory) && product.name.toLowerCase().includes(query.trim().toLowerCase())), [activeCategory, data.products, query]);
  const pageSize = isTablet ? 12 : 6;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const setQuery = (value) => { setQueryState(value); setPage(0); };
  const visibleProducts = filteredProducts.slice(safePage * pageSize, (safePage + 1) * pageSize);
  const activeLabel = data.categories.find((category) => category.id === activeCategory)?.label || 'Products';

  return <View>
    <AppHeader mobileCompact={!isLandscape} title="Price List" subtitle="Live catalogue · updated from business price list" rightContent={<View style={styles.headerCount}><Text style={styles.headerCountValue}>{status === 'loading' ? '…' : data.products.length}</Text><Text style={styles.headerCountLabel}>active products</Text></View>} />
    <View style={styles.toolbar}><View style={styles.searchWrap}><Text style={styles.searchIcon}>⌕</Text><TextInput accessibilityLabel="Search products" placeholder="Search product name" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={styles.searchInput} /></View><View style={styles.updated}><View style={styles.liveDot} /><Text style={styles.updatedText}>{data.updatedAt || 'Live prices'}</Text></View></View>
    {status === 'loading' ? <View style={styles.state}><ActivityIndicator color={colors.blue} /><Text style={styles.stateText}>Loading live price list…</Text></View> : null}
    {status === 'error' ? <View style={styles.state}><Text style={styles.errorTitle}>Price list unavailable</Text><Text style={styles.stateText}>{error}</Text></View> : null}
    {status === 'ready' ? <View style={[styles.catalogue, isTablet && styles.catalogueTablet]}>{isTablet ? <View style={styles.sidebar}><Text style={styles.sidebarTitle}>Categories</Text>{data.categories.map((category) => <CategoryItem key={category.id} category={category} active={activeCategory === category.id} onPress={() => setActiveCategory(category.id)} />)}</View> : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRail}>{data.categories.map((category) => <Pressable key={category.id} onPress={() => setActiveCategory(category.id)} style={[styles.mobileCategory, activeCategory === category.id && styles.mobileCategoryActive]}><Text style={[styles.mobileCategoryText, activeCategory === category.id && styles.mobileCategoryTextActive]}>{category.label}</Text><Text style={[styles.mobileCategoryCount, activeCategory === category.id && styles.mobileCategoryTextActive]}>{category.count}</Text></Pressable>)}</ScrollView>}<View style={styles.productArea}><View style={styles.productHeading}><View><Text style={styles.productTitle}>{activeLabel}</Text><Text style={styles.productSubtitle}>{visibleProducts.length} products</Text></View></View>{visibleProducts.length ? <View style={styles.productGrid}>{visibleProducts.map((product) => <Pressable key={product.id} accessibilityRole="button" style={[styles.productCard, styles.compactProductCard, isTablet ? styles.productCardTablet : styles.productCardPhone]}><View style={styles.productCardTop}><View style={styles.productMark}><UiIcon name={productForm(product.name)} color={colors.blue} size={24} /></View><Text style={[styles.productCardName, styles.compactProductName]} numberOfLines={2}>{product.name}</Text></View>{product.pack ? <Text style={styles.productPack} numberOfLines={1}>{product.pack}</Text> : null}<View style={[styles.productPriceRow, styles.compactPriceRow]}><Text style={[styles.rupee, styles.compactPriceText]}>₹</Text><Text style={[styles.productPrice, styles.compactPriceText]} numberOfLines={1}>{product.price}</Text></View></Pressable>)}</View> : <View style={styles.empty}><Text style={styles.emptyTitle}>No matching products</Text><Text style={styles.emptyText}>Try another product name or category.</Text></View>}</View></View> : null}
  </View>;
}

const styles = StyleSheet.create({
  compactProductCard: { minHeight: 82, paddingVertical: spacing.xs },
  compactProductName: { color: colors.blue, fontSize: 15, lineHeight: 18, fontWeight: '800', marginTop: 0 },
  compactPriceRow: { marginTop: spacing.xs, paddingTop: 0, justifyContent: 'center', alignItems: 'center', alignSelf: 'flex-start' },
  compactPriceText: { color: colors.blue, textAlign: 'left' },
  headerCount: { alignItems: 'center', paddingHorizontal: spacing.sm }, headerCountValue: { color: colors.green, fontSize: 20, fontWeight: '800' }, headerCountLabel: { color: '#B5CDD5', fontSize: 10, marginTop: 1 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md }, searchWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: spacing.md, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, searchIcon: { color: colors.blue, fontSize: 24, marginRight: spacing.sm, marginTop: -4 }, searchInput: { flex: 1, color: colors.ink, fontSize: 13 }, updated: { flexDirection: 'row', alignItems: 'center', gap: 6 }, liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.green }, updatedText: { color: colors.muted, fontSize: 11 }, catalogue: { gap: spacing.md }, catalogueTablet: { flexDirection: 'row', alignItems: 'flex-start' }, sidebar: { width: 220, padding: spacing.sm, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, sidebarTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', padding: spacing.sm, marginBottom: 2 }, categoryItem: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 12, paddingHorizontal: spacing.sm, borderRadius: 10 }, categoryItemActive: { backgroundColor: colors.blueLight }, categoryDot: { width: 8, height: 8, borderRadius: 4 }, categoryLabel: { flex: 1, color: colors.muted, fontSize: 12, fontWeight: '600' }, categoryLabelActive: { color: colors.blue, fontWeight: '800' }, categoryCount: { color: colors.muted, fontSize: 11 }, categoryCountActive: { color: colors.blue, fontWeight: '800' }, categoryRail: { gap: 8, paddingBottom: 2 }, mobileCategory: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 9, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, mobileCategoryActive: { backgroundColor: colors.blue, borderColor: colors.blue }, mobileCategoryText: { color: colors.muted, fontSize: 11, fontWeight: '700' }, mobileCategoryTextActive: { color: colors.white }, mobileCategoryCount: { color: colors.muted, fontSize: 10 }, productArea: { flex: 1 }, productHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }, productTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' }, productSubtitle: { color: colors.muted, fontSize: 11, marginTop: 3 }, productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'stretch' }, productCard: { minHeight: 108, padding: spacing.sm, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, shadowColor: '#173042', shadowOpacity: 0.06, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 1 }, productCardTablet: { width: '31.8%' }, productCardPhone: { width: '47%' }, productCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }, productMark: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.blueLight }, productCardName: { flex: 1, minWidth: 0, flexShrink: 1, color: colors.ink, fontSize: 12, lineHeight: 15, fontWeight: '800' }, productPack: { color: colors.muted, fontSize: 10, marginTop: 4 }, productPriceRow: { flexDirection: 'row', alignItems: 'center', marginTop: 'auto', paddingTop: spacing.xs }, rupee: { color: colors.blue, fontSize: 15, fontWeight: '900', marginRight: 3 }, productPrice: { color: colors.blue, fontSize: 16, fontWeight: '900', minWidth: 0 }, empty: { padding: spacing.xl, alignItems: 'center', borderRadius: 15, backgroundColor: colors.white }, emptyTitle: { color: colors.ink, fontWeight: '800' }, emptyText: { color: colors.muted, fontSize: 12, marginTop: 4 }, state: { padding: spacing.xl, alignItems: 'center', borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border }, stateText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: spacing.sm }, errorTitle: { color: colors.ink, fontWeight: '800' },
});
