import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import AuctionForm from '../components/AuctionForm';
import { useAuctionStore } from '../store/auctionStore';
import { useToastStore } from '../store/toastStore';

export default function CreateAuctionPage() {
  const { createAuction } = useAuctionStore();
  const toast = useToastStore();
  const navigate = useNavigate();

  const handleCreate = async (formData) => {
    const auction = await createAuction(formData);
    toast.success(`"${auction.name}" created! Next, add your teams.`);
    navigate(`/auctions/${auction._id}/teams`);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A8A8A8] hover:text-[#F5B301]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to My Auctions
      </Link>

      <div className="mt-3 mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F5B301]">
          Auction Setup Wizard
        </p>
        <h1 className="mt-1 font-display text-4xl tracking-wide text-[#FFFFFF]">
          CREATE A NEW AUCTION
        </h1>
      </div>

      <AuctionForm wizardMode submitLabel="Create Auction & Continue" onSubmit={handleCreate} />
    </div>
  );
}
