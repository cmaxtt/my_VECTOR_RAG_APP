
async function testQuery() {
  const prompt = "What is the NerveCenter platform?";
  console.log(`Sending query: "${prompt}"`);
  
  try {
    const response = await fetch('http://localhost:3000/api/query', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ prompt })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`HTTP error! status: ${response.status}, body: ${errorText}`);
      return;
    }

    const data = await response.json();
    console.log("Response from server:");
    console.log(JSON.stringify(data, null, 2));
  } catch (error) {
    console.error("Fetch error:", error.message);
  }
}

testQuery();
