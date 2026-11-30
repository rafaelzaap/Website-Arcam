import { render, screen } from '@testing-library/react';
jest.mock('swiper/react', () => ({
  Swiper: ({ children }) => <div>{children}</div>,
  SwiperSlide: ({ children }) => <div>{children}</div>,
}), { virtual: true });
jest.mock('swiper/modules', () => ({
  Autoplay: {},
  Pagination: {},
  Navigation: {},
  EffectFade: {},
}), { virtual: true });
jest.mock('swiper/css', () => ({}), { virtual: true });
jest.mock('swiper/css/pagination', () => ({}), { virtual: true });
jest.mock('swiper/css/navigation', () => ({}), { virtual: true });
jest.mock('swiper/css/effect-fade', () => ({}), { virtual: true });
import App from './App';

test('renders the ARCAM home page', () => {
  render(<App />);
  expect(screen.getByText(/Bem-vindo à ARCAM/i)).toBeInTheDocument();
});
