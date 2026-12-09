import { fireEvent, render } from '@testing-library/react-native';

/**
 * What the screens show when the product list couldn't be downloaded: a
 * clear error with a "try again" that actually calls the catalogue loader —
 * not an endless spinner. The screens' data hooks are stubbed; the loader
 * itself is covered in `catalogLoading.test.ts`.
 */

let mockStatus: 'loading' | 'ready' | 'failed' = 'failed';
const mockRetry = jest.fn(async () => {});

jest.mock('@/hooks/useCatalogLoadStatus', () => ({ useCatalogLoadStatus: () => mockStatus, useCatalogPreviewVersion: () => 0 }));
jest.mock('@/constants/catalog', () => ({ ...jest.requireActual('@/constants/catalog'), retryCatalog: () => mockRetry() }));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/contexts/SearchContext', () => ({
  useSearch: () => ({ query: '', descriptors: [], submitted: false, setSearch: jest.fn(), clear: jest.fn() }),
}));
jest.mock('@/contexts/SearchHistoryContext', () => ({ useSearchHistory: () => ({ entries: [], record: jest.fn() }) }));
jest.mock('@/contexts/StylePreferencesContext', () => ({
  useStylePreferences: () => ({ sizeTop: undefined, sizeBottom: undefined, measurements: {} }),
}));
jest.mock('@/contexts/WardrobeContext', () => ({ useWardrobe: () => ({ savedIds: new Set<string>() }) }));
jest.mock('@/components/WardrobePicker', () => ({ useSaveToWardrobe: () => jest.fn() }));
jest.mock('@/hooks/useLiveProducts', () => ({ useLiveProducts: () => ({ verify: jest.fn(), resolve: (p: unknown) => p }) }));

// eslint-disable-next-line import/first
import DiscoverScreen from '@/app/(tabs)/index';
// eslint-disable-next-line import/first
import { DepartmentShop } from '@/components/DepartmentShop';

beforeEach(() => mockRetry.mockClear());

describe('home page', () => {
  it('shows an error with "try again" — not a spinner — when the product list failed to load', () => {
    mockStatus = 'failed';
    const { getByText, queryByLabelText } = render(<DiscoverScreen />);
    getByText('can’t load the feed');
    expect(queryByLabelText('loading the catalogue')).toBeNull();
  });

  it('"try again" actually calls the catalogue loader again', () => {
    mockStatus = 'failed';
    const { getByText } = render(<DiscoverScreen />);
    fireEvent.press(getByText('try again'));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });

  it('still shows the spinner while the list is genuinely loading', () => {
    mockStatus = 'loading';
    const { getByLabelText, queryByText } = render(<DiscoverScreen />);
    getByLabelText('loading the catalogue');
    expect(queryByText('can’t load the feed')).toBeNull();
  });
});

describe('women\'s / men\'s shop page', () => {
  it('shows the same error and a working retry when the list failed to load', () => {
    mockStatus = 'failed';
    const { getByText } = render(<DepartmentShop department="women" />);
    getByText('can’t load the shop');
    fireEvent.press(getByText('try again'));
    expect(mockRetry).toHaveBeenCalledTimes(1);
  });
});
