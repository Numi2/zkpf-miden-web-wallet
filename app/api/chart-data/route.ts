import { NextResponse } from "next/server";

const BASE_API_URL = "https://api.midenbrowserwallet.com";

export async function GET() {
  try {
    const response = await fetch(`${BASE_API_URL}/chart-data`, {
      headers: {
        "Content-Type": "application/json",
      },
      next: { revalidate: 60 }, // Cache for 60 seconds
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: "Failed to fetch chart data" },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data);
  } catch (error) {
    console.error("Error fetching chart data:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

