import { Metadata } from 'next';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
  },
};

export default function StripeSuccessLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
