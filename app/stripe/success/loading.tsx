export default function StripeSuccessLoading() {
  return (
    <div className="container mx-auto px-4 py-16 max-w-2xl">
      <div className="bg-card border border-border rounded-lg p-8 text-center">
        <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <h1 className="text-2xl font-bold mb-2">Processing Your Payment</h1>
        <p className="text-muted-foreground">
          Please wait while we confirm your payment and activate your Pro features...
        </p>
      </div>
    </div>
  );
}
